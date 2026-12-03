import { outdatedTranslations } from "../../runtime/locales";
import { Command, Option } from "commander";
import { createInterface } from "node:readline/promises";
import { stripVTControlCharacters } from "node:util";
import { CliError } from "../../runtime/errors";
import {
  discardStage,
  extendSession,
  listMembers,
  listNamedSessions,
  parseTtl,
  push,
  requestReview,
  stageDiff,
  stageConflicts,
  stagePreview,
  stageStatus,
  syncAfterPublish,
  updateDraftSchema,
  undoStage,
} from "../../runtime/sessions";
import { describeItemKey, draftSchemaWarnings } from "../../runtime/compile";
import { renderInspection, renderProblems, renderStageDiff } from "./draftOutput";
import { stageCommit } from "../../runtime/publish";
import { waitTimeout } from "../../runtime/duration";
import { connect, runAction, table } from "../output";
import { confirm, draftOptions, maybeConnect, workFor, type DraftOptions } from "./draftOptions";

function printOutdated(items: Array<{ ref: string; locales: string[] }>) {
  for (const item of items)
    console.error(`${item.ref} outdates ${item.locales.join(", ")}. Run 'atmyapp locales export --space --status outdated' with --locale.`);
}

export function stageCommand() {
  return new Command("stage")
    .description("Stage local content and hand it to a reviewer")
    .addCommand(draftOptions(new Command("commit"), { write: true })
      .description("Publish the active space’s named draft")
      .requiredOption("-m, --message <message>", "Publication message")
      .option("--accept-warnings", "Accept publication warnings in an interactive terminal")
      .option("--operation-id <id>", "Resume a publish with this operation ID")
      .addHelpText("after", "\nExamples:\n  atmyapp stage commit -m 'Update website copy' --dry-run\n  atmyapp stage commit -m 'Update website copy'")
      .action((options: DraftOptions & { message: string; acceptWarnings?: boolean; operationId?: string }) => runAction(options,
        async ({ json }) => {
          let shown = false;
          const printWarnings = (issues: Array<{ message?: unknown; path?: unknown }>) => {
            for (const issue of issues) {
              if (typeof issue.message !== "string") continue;
              console.error(stripVTControlCharacters((typeof issue.path === "string" ? issue.path + " " : "") + issue.message));
            }
            shown = true;
          };
          try {
            const { api } = connect(options);
            const result = await stageCommit(api, workFor(options), {
              ...options, terminal: Boolean(process.stdin.isTTY),
              confirmWarnings: async (issues) => {
                printWarnings(issues);
                const terminal = createInterface({ input: process.stdin, output: process.stderr });
                try { return /^y(es)?$/i.test((await terminal.question("Publish with these warnings? [y/N] ")).trim()); }
                finally { terminal.close(); }
              },
            });
            return result.dryRun ? result : { ...result, localCopy: await syncAfterPublish(api) };
          } catch (error) {
            if (!json && !shown && error instanceof CliError && error.code === "needs_confirmation" && Array.isArray(error.details?.issues)) {
              printWarnings(error.details.issues);
            }
            throw error;
          }
        },
        (result, { logger }) => {
          if (result.dryRun) {
            renderInspection(result.inspection);
            if (result.mergeable.length)
              logger.info(`Publishing first merges newer published changes into ${result.mergeable.length} item(s); no field conflicts.`);
          } else {
            if (result.merged.length)
              logger.info(`Merged newer published changes into ${result.merged.length} item(s); no field conflicts.`);
            logger.info("Published " + result.commitSha + " (projection " + result.projection + ").");
            if (result.localCopy?.note) logger.warn(result.localCopy.note);
            else if (result.localCopy) logger.info("Updated the local copy; this space can be used for new edits.");
          }
        })))
    .addCommand(draftOptions(new Command("update-schema"), { write: true })
      .description("Carry draft changes saved before a schema change onto the current schema")
      .addHelpText("after", "\nRenames recorded by 'atmyapp migrate' are replayed on your changes; anything published meanwhile is kept for review.\n\nExample: atmyapp stage update-schema --dry-run")
      .action((options: DraftOptions) => runAction(options,
        () => updateDraftSchema(connect(options).api, workFor(options), options.dryRun),
        (result) => {
          if (!result.blocked.length) return console.log("No draft items are blocked by a schema change.");
          if (result.dryRun || !result.result) {
            console.log(`Would update ${result.blocked.length} item(s):`);
            for (const key of result.blocked) console.log(`  ${describeItemKey(key)}`);
            return;
          }
          if (result.result.status === "changed")
            return console.error("The draft or published content changed while checking. Run the command again.");
          for (const key of result.result.updated) console.log(`Updated ${describeItemKey(key)}`);
          for (const key of result.result.renamesUnknown)
            console.error(`Check the field names of ${describeItemKey(key)}: an earlier migration didn't record its renames.`);
          for (const key of result.result.unsupported)
            console.error(`${describeItemKey(key)} can't be carried over automatically. Discard it ('atmyapp content rm' or the dashboard) and make it again.`);
          if (result.result.updated.length)
            console.log("Review with 'atmyapp stage commit --dry-run' before publishing.");
        })))
    .addCommand(draftOptions(new Command("conflicts"))
      .description("Inspect conflicts between a named draft and current published content")
      .addHelpText("after", "\nExample: atmyapp stage conflicts --json")
      .action((options: DraftOptions) => runAction(options,
        () => stageConflicts(connect(options).api, workFor(options)), renderProblems)))

    .addCommand(
      draftOptions(new Command("push"), { write: true })
        .description("Validate and push changes from the active space")
        .argument("[refs...]", "Push only these content references")
        .option("--ttl <duration>", "Lifetime for a new draft, e.g. 24h")
        .option("--operation-id <id>", "Resume a pending push with this ID")
        .addHelpText("after", "\nExamples:\n  atmyapp stage push doc:home --dry-run\n  atmyapp stage push --json")
        .action((refs: string[], options: DraftOptions & { ttl?: string; operationId?: string }) =>
          runAction(
            options,
            async () => {
              const work = workFor(options);
              const warnings = draftSchemaWarnings(work, process.cwd());
              const outdated = outdatedTranslations(work);
              const result = await push(work, options.dryRun ? undefined : connect(options).api, {
                refs,
                dryRun: options.dryRun,
                operationId: options.operationId,
                ttlSeconds: options.ttl === undefined ? undefined : parseTtl(options.ttl),
                onOperation: (id) => console.error(`Operation ${id}`),
              });
              return { ...result, warnings, outdatedTranslations: outdated };
            },
            (result) => {
              console.log(
                `${result.dryRun ? "Would stage" : "Staged"} ${result.dryRun ? result.items.length : result.staged} changes in ${result.batches} batch(es).`,
              );
              if ("session" in result && result.session) console.log(`Draft ${result.session.sessionId}`);
              for (const warning of result.warnings) console.error(warning.message);
              printOutdated(result.outdatedTranslations);
              for (const issue of result.issues) console.log(`${issue.ref}${issue.pointer}: ${issue.message}`);
            },
          ),
        ),
    )
    .addCommand(
      draftOptions(new Command("status"))
        .description("Check the active space and its named draft")
        .addHelpText("after", "\nExample: atmyapp stage status --json")
        .action((options: DraftOptions) =>
          runAction(
            options,
            async () => {
              const work = workFor(options);
              return { ...await stageStatus(work, maybeConnect(options)), outdatedTranslations: outdatedTranslations(work) };
            },
            (result) => {
              console.log(
                result.session
                  ? `${result.session.name} · ${result.session.reviewState} · expires ${result.session.expiresAt}`
                  : result.link
                    ? `Draft ${result.link.sessionId}`
                    : "No named draft is linked.",
              );
              console.log(table(result.items, ["ref", "state"]));
              printOutdated(result.outdatedTranslations);
            },
          ),
        ),
    )
    .addCommand(
      draftOptions(new Command("ls"), { space: false })
        .description("List named drafts in the project")
        .addOption(new Option("--state <state>").choices(["open", "in_review", "sent_back"]))
        .option("--mine", "Show only drafts owned by this key")
        .addHelpText("after", "\nExample: atmyapp stage ls --mine")
        .action((options: DraftOptions & Parameters<typeof listNamedSessions>[1]) =>
          runAction(
            options,
            async () => ({ sessions: await listNamedSessions(connect(options).api, options) }),
            (result) =>
              console.log(
                table(
                  result.sessions.map((session) => ({
                    ...session,
                    owner: session.owner.displayName,
                    reviewer: session.reviewer?.name,
                  })),
                  ["name", "sessionId", "owner", "reviewState", "reviewer", "itemCount", "expiresAt"],
                ),
              ),
          ),
        ),
    )
    .addCommand(
      draftOptions(new Command("diff"))
        .description("Compare the named draft with current published content")
        .argument("[ref]")
        .addHelpText("after", "\nExample: atmyapp stage diff entry:posts/article")
        .action((ref: string | undefined, options: DraftOptions) =>
          runAction(
            options,
            async () => stageDiff(connect(options).api, workFor(options), ref),
            renderStageDiff,
          ),
        ),
    )
    .addCommand(
      draftOptions(new Command("undo"), { write: true })
        .description("Undo a saved step in the named draft")
        .argument("[stepId]")
        .addHelpText("after", "\nExample: atmyapp stage undo --dry-run")
        .action((stepId: string | undefined, options: DraftOptions) =>
          runAction(
            options,
            async () => undoStage(connect(options).api, workFor(options), stepId, options.dryRun),
            (result) => {
              if (result.dryRun) return console.log(`Would undo ${result.stepId ? `step ${result.stepId}` : "the last saved step"} of ${result.sessionId}.`);
              console.log(`Undid step ${"stepId" in result ? result.stepId : ""}.`);
              for (const key of "restoredItemKeys" in result ? result.restoredItemKeys : []) console.log(`  restored ${describeItemKey(key)}`);
            },
          ),
        ),
    )
    .addCommand(
      draftOptions(new Command("discard"), { write: true, confirm: true })
        .description("Discard the named draft and keep the local working copy")
        .addHelpText("after", "\nExample: atmyapp stage discard --yes")
        .action((options: DraftOptions) =>
          runAction(
            options,
            async () => {
              const work = workFor(options);
              await confirm(options, "Discard this space's named draft?");
              return discardStage(connect(options).api, work, options.dryRun);
            },
            (result) =>
              console.log(
                result.dryRun
                  ? `Would discard ${result.sessionId}. Local files stay as they are.`
                  : `Discarded ${result.sessionId}. Local files stay as they are; 'atmyapp stage push' starts a new draft.`,
              ),
          ),
        ),
    )
    .addCommand(
      draftOptions(new Command("preview"))
        .description("Get the managed website preview URL")
        .option("--wait", "Wait until the preview server is ready (it can take a minute to start)")
        .option("--timeout <duration>", "Longest wait with --wait: 5s to 15m (default 3m)")
        .addHelpText(
          "after",
          "\nThe result's state is ready, starting, error, ended or unknown. While it is starting, the link shows a loading page and reloads itself when ready.\n\nExample: atmyapp stage preview --wait --json",
        )
        .action((options: DraftOptions & { wait?: boolean; timeout?: string }) =>
          runAction(
            options,
            async ({ json }) =>
              stagePreview(connect(options).api, workFor(options), {
                wait: options.wait,
                timeoutMs: waitTimeout("preview", options.timeout),
                onWaiting: json ? undefined : () => console.error("Waiting for the preview server to start…"),
              }),
            (result) => {
              console.log(result.url);
              if (result.state === "starting")
                console.error("The preview server is starting (usually under a minute). Run 'atmyapp stage preview --wait' to wait for it.");
              else if (result.state === "error")
                console.error("The preview server failed to start. Run 'atmyapp stage preview --wait' to try again.");
              else if (result.state === "ended") console.error("This preview has ended. Check 'atmyapp stage status'.");
            },
          ),
        ),
    )
    .addCommand(
      draftOptions(new Command("extend"), { write: true })
        .description("Extend the named draft's lifetime")
        .requiredOption("--ttl <duration>", "Lifetime from now, 1h–7d")
        .addHelpText("after", "\nExample: atmyapp stage extend --ttl 3d")
        .action((options: DraftOptions & { ttl: string }) =>
          runAction(
            options,
            async () => extendSession(connect(options).api, workFor(options), parseTtl(options.ttl), options.dryRun),
            (result) =>
              console.log(result.session ? `${result.sessionId} now expires ${result.session.expiresAt}.` : `Would extend ${result.sessionId} by ${options.ttl}.`),
          ),
        ),
    )
    .addCommand(
      draftOptions(new Command("review"), { write: true })
        .description("Ask a project member to review the named draft")
        .requiredOption("--to <email-or-user-id>", "Choose a member who can edit content")
        .option("--message <text>", "Review note (up to 2,000 characters)")
        .addHelpText(
          "after",
          "\nExample: atmyapp stage review --to editor@example.com --message 'Please check the headline'",
        )
        .action((options: DraftOptions & { to: string; message?: string }) =>
          runAction(
            options,
            async () =>
              requestReview(connect(options).api, workFor(options), options.to, options.message, options.dryRun),
            (result) =>
              console.log(
                `${result.dryRun ? "Would ask" : "Asked"} ${result.reviewer.name} to review ${result.sessionId}.`,
              ),
          ),
        ),
    );
}

export function membersCommand() {
  return new Command("members").description("Find project members who can review drafts").addCommand(
    draftOptions(new Command("ls"), { space: false })
      .description("List project members, optionally filtered by capability")
      .option("--can <capability>", "E.g. content.edit or content.publish")
      .addHelpText("after", "\nExample: atmyapp members ls --can content.edit --json")
      .action((options: DraftOptions & { can?: string }) =>
        runAction(
          options,
          async () => ({ members: await listMembers(connect(options).api, options.can) }),
          (result) => console.log(table(result.members, ["name", "email", "userId", "roles", "via"])),
        ),
      ),
  );
}
