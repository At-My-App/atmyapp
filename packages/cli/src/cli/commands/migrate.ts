import { localizationHints } from "../../runtime/schema";
import { Command } from "commander";
import { randomUUID } from "crypto";
import type { MigrationOperation } from "@atmyapp/structure";
import {
  getMigrateConfig,
  Logger,
  MigrateOptions,
  buildClearRequestFromOptions,
  findCanonicalSchemaFile,
  loadCanonicalSchemaFile,
  logMigrationConflictGuidance,
  logMigrationPlan,
  mergeClearRequests,
  ensureAmaDirectory,
  incompatibleChanges,
  planNeedsConfirmation,
  readMigrationRecord,
  readOperationsFile,
  saveMigrationRecord,
  saveOutputToFile,
  suggestedClearFromPlan,
  uploadDefinitions,
} from "../utils";
import {
  applyRemoteMigration,
  getRemoteMigrationStatus,
  planRemoteMigration,
  reconcileRemoteMigration,
  runCanonicalMigrate,
  type MigrationTarget,
  type RemoteMigrationPlan,
  type UploadStructureClearRequest,
} from "../../runtime";
import type { OutputDefinition } from "../types/migrate";
import { CliError, EXIT } from "../../runtime/errors";
import { ApiClient, projectApiUrl, type PendingApproval } from "../../runtime/api";
import { detectProjectIdFromUrl, resolveCredentials } from "../../runtime/session";
import { browserLoginSession } from "../../runtime/credentials";
import { approvalOptions, requestedProject, withConnectionOptions, type CommonOptions, type ConnectionOptions } from "../output";

type MigrateCommandOptions = MigrateOptions & ConnectionOptions & {
  clearCollection?: string[];
  clearContent?: string[];
  clearColumn?: string[];
  dangerouslyResolveAllConflicts?: boolean;
  operations?: string;
  branch?: string;
  yes?: boolean;
  json?: boolean;
};

class MigrationExit extends Error {
  constructor(
    message: string,
    readonly result?: Record<string, unknown>,
  ) {
    super(message);
  }
}

function askYesNo(question: string): Promise<boolean> {
  return new Promise((resolve) => {
    const rl = require("readline").createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer: string) => {
      rl.close();
      resolve(["y", "yes"].includes(answer.trim().toLowerCase()));
    });
  });
}

async function compileSchema(logger: Logger, config: Record<string, unknown>) {
  const canonicalSchemaFile = await findCanonicalSchemaFile(logger);
  if (!canonicalSchemaFile) {
    throw new Error(
      "No canonical schema file found. Add atmyapp.schema.ts, atmyapp.schema.mts, atmyapp.schema.js, atmyapp.schema.mjs, atmyapp.schema.json, or one of the legacy ama.schema.* names to your project root.",
    );
  }
  const schema = await loadCanonicalSchemaFile(canonicalSchemaFile, logger);
  const { output } = await runCanonicalMigrate({
    schema,
    config,
    dryRun: true,
    upload: false,
  });
  return output;
}

function migrationTarget(
  config: Record<string, unknown>,
  branch?: string,
): MigrationTarget {
  if (typeof config.url !== "string" || !config.url)
    throw new Error("Base URL not provided in session. Please run 'use' command first.");
  return {
    url: config.url,
    token: typeof config.token === "string" ? config.token : undefined,
    branch,
  };
}

/**
 * Plan against the target environment, confirm, then apply exactly that plan
 * under a fresh operation ID. Returns the machine-readable result.
 */
async function runPlannedMigration(input: {
  target: MigrationTarget;
  output: OutputDefinition;
  operations: MigrationOperation[];
  clear?: UploadStructureClearRequest;
  options: MigrateCommandOptions;
  logger: Logger;
}): Promise<Record<string, unknown> | "legacy"> {
  const { target, output, operations, options, logger } = input;
  let clear = input.clear;
  let planned = await planRemoteMigration(target, { output, operations, clear });
  if (!planned.ok && planned.status === 404) return "legacy";
  if (!planned.ok) throw new MigrationExit(`Could not plan the migration: ${planned.error}`);
  let plan: RemoteMigrationPlan = planned.data.plan;

  const destructiveOnly =
    plan.blocks.length > 0 &&
    plan.blocks.every((block) => block.code === "destructive-change");
  if (destructiveOnly && options.dangerouslyResolveAllConflicts) {
    logger.warn(
      "Dangerous conflict shortcut enabled. Planning again with clears for every destructive conflict in this plan.",
    );
    clear = mergeClearRequests(clear, suggestedClearFromPlan(plan));
    planned = await planRemoteMigration(target, { output, operations, clear });
    if (!planned.ok) throw new MigrationExit(`Could not plan the migration: ${planned.error}`);
    plan = planned.data.plan;
  }

  if (!options.json) logMigrationPlan(plan, logger);
  if (plan.unchanged) return { status: "unchanged", plan };
  if (plan.blocks.length) {
    if (!options.json && plan.destructive.issues.length)
      logMigrationConflictGuidance(
        {
          code: "DESTRUCTIVE_STRUCTURE_CHANGE_REQUIRES_CLEAR",
          branch: plan.branch,
          issues: plan.destructive.issues,
          suggestedClear: suggestedClearFromPlan(plan),
        },
        logger,
        options,
        clear,
      );
    throw new MigrationExit("The migration is blocked. Nothing was changed.", {
      status: "blocked",
      plan,
    });
  }

  if (options.dryRun) {
    if (!options.json)
      logger.info(
        planNeedsConfirmation(plan)
          ? "Dry run: nothing was changed. Applying this plan needs --yes or a confirmation."
          : "Dry run: nothing was changed. Run without --dry-run to apply this plan.",
      );
    return { status: "dry-run", plan };
  }

  if (planNeedsConfirmation(plan) && !options.yes) {
    const incompatible = incompatibleChanges(plan);
    if (!process.stdin.isTTY || options.json)
      throw new MigrationExit(
        incompatible.length && !plan.effects.changedResources.length
          ? "This plan makes incompatible schema changes. Review it and run again with --yes to apply it."
          : "This plan changes stored content. Review it and run again with --yes to apply it.",
        { status: "confirmation-required", plan },
      );
    if (!(await askYesNo("Apply this migration? (y/N) ")))
      throw new MigrationExit("Migration cancelled. Nothing was changed.", {
        status: "cancelled",
        plan,
      });
  }

  // Reaching this point means the plan, including its warnings, was approved.
  const operationId = `cli-${randomUUID()}`;
  saveMigrationRecord({
    formatVersion: 1,
    operationId,
    planDigest: plan.digest,
    url: target.url,
    branch: target.branch,
    output,
    operations,
    clear,
    acceptWarnings: true,
    startedAt: new Date().toISOString(),
  });
  const apply = () =>
    applyRemoteMigration(target, {
      output,
      operations,
      clear,
      planDigest: plan.digest,
      operationId,
      acceptWarnings: true,
    });
  let applied = await apply();
  if (!applied.ok && applied.code === "approval_required") {
    // Deleting stored content waits for the owner, like publishing deletions.
    const approvals = new ApiClient(
      { url: target.url, token: target.token ?? "", projectId: detectProjectIdFromUrl(target.url) ?? "" },
      { approval: approvalOptions(options as CommonOptions) },
    );
    await approvals.waitForApproval(applied.data?.approval as PendingApproval | undefined);
    applied = await apply();
  }
  if (!applied.ok) {
    if (applied.uncertain)
      throw new MigrationExit(
        `The server did not confirm the migration (${applied.error}). It may have been applied. Check with: atmyapp migrate-status ${operationId}`,
        { status: "unknown", operationId, plan },
      );
    if (applied.code === "WARNINGS_NOT_ACCEPTED")
      throw new MigrationExit(
        "The server requires the plan's content warnings to be approved. Nothing was written. Run the migration again and confirm the plan.",
        { status: "failed", operationId },
      );
    if (applied.code === "PLAN_STALE")
      throw new MigrationExit(
        "Content or schema changed after this plan was made. Nothing was written. Run the migration again to review a fresh plan.",
        { status: "stale", operationId },
      );
    throw new MigrationExit(`Migration failed: ${applied.error}`, {
      status: "failed",
      operationId,
    });
  }
  if (applied.data.reconcileNeeded)
    logger.warn(
      `The migration is committed, but follow-up work did not finish. Run: atmyapp migrate-status ${operationId} --reconcile`,
    );
  if (plan.effects.changedResources.length && !options.json)
    logger.warn(
      "Stored content changed shape. The automatic website rebuild is built but not published, so the live site keeps working: update your site's code for the new fields, then run 'atmyapp hosting deploy'.",
    );
  return { status: "applied", operationId, plan, result: applied.data };
}

export function migrateCommand(): Command {
  return withConnectionOptions(new Command("migrate"))
    .description(
      "Plan the schema change against the target environment's content, then apply it",
    )
    .option(
      "--dry-run",
      "Show the plan for the target environment without changing anything (offline: compile only)",
      false,
    )
    .option(
      "--operations <file>",
      "JSON file with explicit content operations (renameField, backfillField)",
    )
    .option("--branch <name>", "Target environment branch (default: main)")
    .option("-y, --yes", "Apply a plan that changes stored content without asking", false)
    .option("--json", "Print the plan and result as JSON", false)
    .option(
      "--clear-collection <name>",
      "Clear all entries from a collection before removing it",
      collectValues,
      [] as string[],
    )
    .option(
      "--clear-content <name>",
      "Clear a structured content file before removing it",
      collectValues,
      [] as string[],
    )
    .option(
      "--clear-column <collection.column>",
      "Confirm hiding a removed column; its stored values are retained",
      collectValues,
      [] as string[],
    )
    .option(
      "--dangerously-resolve-all-conflicts",
      "Plan again with clears for every destructive conflict in the current plan",
      false,
    )
    .option("--verbose", "Enable verbose logging", false)
    .action(async (options: MigrateCommandOptions) => {
      const startTime = Date.now();
      // With --json, stdout carries exactly one JSON document; logs go to stderr.
      const logger = new Logger(options.verbose, { stderr: options.json });

      try {
        logger.verbose_log(`Options: ${JSON.stringify(options)}`);

        // Standard credentials (flags, ATMYAPP_CLI_*, browser login,
        // .ama/session.json); a dry run needs none.
        const config = withStandardConnection(
          getMigrateConfig(process.cwd(), { allowMissingSession: true }),
          options,
        );
        ensureAmaDirectory(logger);
        const output = await compileSchema(logger, config as Record<string, unknown>);
        logger.success(
          `Loaded ${Object.keys(output.definitions).length} definitions from canonical schema.`,
        );
        saveOutputToFile(output, logger);
        for (const hint of localizationHints(output)) logger.warn(hint);
        const operations = options.operations
          ? readOperationsFile(options.operations)
          : [];

        // A dry run plans against the target environment when it can reach
        // it (planning writes nothing); offline, only the local compile ran.
        if (options.dryRun && typeof (config as Record<string, unknown>).url !== "string") {
          logger.info(
            "Dry run: the schema compiled locally. Connect a project ('atmyapp use') to preview the plan against its content.",
          );
          return;
        }

        const requestedClear = buildClearRequestFromOptions(options);
        const target = migrationTarget(config as Record<string, unknown>, options.branch);
        const result = await runPlannedMigration({
          target,
          output,
          operations,
          clear: requestedClear,
          options,
          logger,
        });

        if (result === "legacy" && options.dryRun) {
          logger.info("Dry run: this server can't preview migration plans; the schema compiled locally.");
          if (options.json) printJson({ status: "dry-run", legacy: true });
          return;
        }
        if (result === "legacy") {
          if (operations.length)
            throw new Error(
              "This server does not support migration plans, so --operations cannot be applied. Update the server first.",
            );
          logger.warn(
            "This server does not support migration plans. Uploading the schema directly.",
          );
          await runLegacyUpload(output, config, logger, requestedClear, options);
          if (options.json) printJson({ status: "applied", legacy: true });
        } else if (options.json) {
          printJson(result);
        }

        const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);
        if (!options.dryRun) logger.success(`Migration completed in ${totalTime}s.`);
      } catch (error: unknown) {
        if (error instanceof MigrationExit) {
          if (options.json)
            printJson(error.result ?? { status: "failed", error: error.message });
          logger.error(error.message);
          process.exit(migrationExitCode(error.result?.status));
        }
        const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);
        const message =
          error instanceof Error ? error.message : "Unknown error";
        const cliError = error instanceof CliError ? error : undefined;
        if (options.json) printJson({ status: "error", error: message, ...(cliError ? { code: cliError.code, ...(cliError.fix ? { fix: cliError.fix } : {}) } : {}) });
        logger.error(`Fatal error after ${totalTime}s: ${message}`, cliError ? undefined : error);
        if (cliError?.fix) logger.info(cliError.fix);
        process.exit(cliError?.exitCode ?? 1);
      }
    });
}

/** One spelling per project URL, so records from older runs still match. */
function normalizedProjectUrl(url: string): string {
  const projectId = detectProjectIdFromUrl(url);
  try {
    return projectId ? projectApiUrl(url, projectId, "").replace(/\/+$/, "") : url.replace(/\/+$/, "");
  } catch {
    return url;
  }
}

/**
 * Credentials in the standard order: flags, ATMYAPP_CLI_* variables, a
 * matching browser login, then what getMigrateConfig read (.ama/session.json).
 * When they come from the session file, its URL is used exactly as before.
 * Without credentials a dry run still works.
 */
function withStandardConnection<T extends object>(
  config: T,
  options: ConnectionOptions & { dryRun?: boolean },
): T {
  const fromConfig = config as { url?: unknown; token?: unknown; projectId?: unknown };
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);
  const flagsGiven = Boolean(options.token || options.url || requestedProject(options));
  // A schema push must never land in another project: without --project, a
  // browser login only counts when it is for the session file's project.
  const configuredProject = text(fromConfig.projectId) ?? (text(fromConfig.url) && detectProjectIdFromUrl(text(fromConfig.url)!));
  try {
    const session = resolveCredentials({
      flags: { token: options.token, url: options.url, projectId: requestedProject(options) ?? (options.url ? undefined : configuredProject || undefined) },
      env: process.env,
      loginSession: () => browserLoginSession(requestedProject(options) ?? configuredProject ?? null),
      sessionFile: { url: text(fromConfig.url), token: text(fromConfig.token), projectId: text(fromConfig.projectId) },
    });
    if (session.sources.url === "session-file" && session.sources.token === "session-file") return config;
    return {
      ...config,
      url: projectApiUrl(session.url, session.projectId, "").replace(/\/+$/, ""),
      token: session.token,
      projectId: session.projectId,
    };
  } catch (error) {
    if (!(error instanceof CliError)) throw error;
    // The session file's URL already names the project in practice; keep the
    // old behaviour when nothing else was asked for.
    if (!flagsGiven && text(fromConfig.url)) return config;
    if (options.dryRun) return config;
    throw error;
  }
}

async function runLegacyUpload(
  output: OutputDefinition,
  config: ReturnType<typeof getMigrateConfig>,
  logger: Logger,
  requestedClear: UploadStructureClearRequest | undefined,
  options: MigrateCommandOptions,
) {
  let uploadResult = await uploadDefinitions(output, config, logger, requestedClear);
  if (
    !uploadResult.success &&
    uploadResult.conflict &&
    options.dangerouslyResolveAllConflicts
  ) {
    logger.warn(
      "Dangerous conflict shortcut enabled. Retrying once with the server's suggested clear payload for this exact conflict.",
    );
    uploadResult = await uploadDefinitions(
      output,
      config,
      logger,
      mergeClearRequests(requestedClear, uploadResult.conflict.suggestedClear),
    );
  }
  if (!uploadResult.success) {
    if (uploadResult.conflict)
      logMigrationConflictGuidance(
        uploadResult.conflict,
        logger,
        options,
        requestedClear,
      );
    throw new MigrationExit(
      uploadResult.conflict
        ? "Migration was blocked on the server, but definitions were generated and saved locally."
        : "Upload failed, but definitions were generated successfully.",
    );
  }
}

export function migrateStatusCommand(): Command {
  return withConnectionOptions(new Command("migrate-status"))
    .description(
      "Check whether a migration was applied, and finish its follow-up work",
    )
    .argument("[operationId]", "Operation ID (default: the last migration started here)")
    .option("--branch <name>", "Target environment branch (default: main)")
    .option(
      "--reconcile",
      "Re-run follow-up work for a committed migration, using the schema and operations it was applied with",
      false,
    )
    .option(
      "--operations <file>",
      "Operations file, only for a migration started elsewhere (without a local record)",
    )
    .option("--json", "Print the result as JSON", false)
    .option("--verbose", "Enable verbose logging", false)
    .action(
      async (
        operationIdArgument: string | undefined,
        options: ConnectionOptions & {
          branch?: string;
          reconcile?: boolean;
          operations?: string;
          json?: boolean;
          verbose?: boolean;
        },
      ) => {
        const logger = new Logger(Boolean(options.verbose), {
          stderr: options.json,
        });
        try {
          const record = readMigrationRecord(operationIdArgument);
          const operationId = operationIdArgument ?? record?.operationId;
          if (!operationId)
            throw new Error("No operation ID given and no migration was started from this directory.");
          const config = withStandardConnection(getMigrateConfig(process.cwd(), { allowMissingSession: true }), options);
          const target = migrationTarget(
            config as Record<string, unknown>,
            options.branch ?? record?.branch,
          );
          // A record names where its migration went; never ask another project.
          if (record && normalizedProjectUrl(record.url) !== normalizedProjectUrl(target.url))
            throw new Error(
              `Migration ${operationId} was sent to ${record.url}, but this session uses ${target.url}. Switch back with 'atmyapp use' first.`,
            );
          if (record && (record.branch ?? "main") !== (target.branch ?? "main"))
            throw new Error(
              `Migration ${operationId} was applied to branch "${record.branch ?? "main"}", not "${target.branch ?? "main"}".`,
            );
          const where = `${target.url} (${target.branch ?? "main"})`;
          const status = await getRemoteMigrationStatus(target, operationId);
          if (!status.ok) throw new Error(`Could not read the migration status: ${status.error}`);

          if (status.data.status === "not-found") {
            if (options.json) printJson(status.data);
            logger.warn(
              `Migration ${operationId} was not applied to ${where}. Nothing was changed; run the migration again.`,
            );
            return;
          }
          logger.success(
            `Migration ${operationId} is committed (${status.data.commitSha?.slice(0, 12)}).`,
          );
          if (!options.reconcile) {
            if (options.json) printJson(status.data);
            return;
          }

          if (!record)
            logger.warn(
              "No local record of this migration. Using the current schema files; the server checks that they match what was applied.",
            );
          const request = record
            ? { output: record.output, operations: record.operations, clear: record.clear }
            : {
                output: await compileSchema(logger, config as Record<string, unknown>),
                operations: options.operations ? readOperationsFile(options.operations) : [],
              };
          const reconciled = await reconcileRemoteMigration(target, operationId, request);
          if (!reconciled.ok) throw new Error(`Reconciliation failed: ${reconciled.error}`);
          if (options.json) printJson(reconciled.data);
          if (reconciled.data.reconcileNeeded) {
            logger.error("Some follow-up work still failed. Try again later.");
            process.exit(1);
            return;
          }
          logger.success("Follow-up work is complete.");
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const cliError = error instanceof CliError ? error : undefined;
          if (options.json) printJson({ status: "error", error: message, ...(cliError ? { code: cliError.code } : {}) });
          logger.error(message);
          if (cliError?.fix) logger.info(cliError.fix);
          process.exit(cliError?.exitCode ?? 1);
        }
      },
    );
}

/** Exit codes agents can branch on (runtime/errors.ts EXIT). */
export function migrationExitCode(status: unknown): number {
  switch (status) {
    case "confirmation-required":
      return EXIT.confirmation;
    case "blocked":
      return EXIT.validation;
    case "stale":
      return EXIT.conflict;
    default:
      return EXIT.error;
  }
}

/** The only stdout output in --json mode. */
function printJson(value: unknown) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function collectValues(value: string, previous: string[]): string[] {
  previous.push(value);
  return previous;
}
