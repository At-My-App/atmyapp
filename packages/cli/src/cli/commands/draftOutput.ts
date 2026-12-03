import chalk from "chalk";
import { describeItemKey } from "../../runtime/compile";
import type { MergeConflict } from "../../runtime/merge";
import { table } from "../output";

/** A value in one short line. */
export function brief(value: unknown, width = 60): string {
  const text = value === undefined ? "(none)" : typeof value === "string" ? JSON.stringify(value) : JSON.stringify(value) ?? String(value);
  return text.length > width ? text.slice(0, width - 1) + "…" : text;
}

/** One line per field conflict: where it is and both values. */
export function conflictLines(conflicts: Array<MergeConflict & { ref: string }>): string[] {
  return conflicts.map(
    (conflict) => `${conflict.ref}#${conflict.pointer || "/"}  yours: ${brief(conflict.ours, 40)}  published: ${brief(conflict.theirs, 40)}`,
  );
}

export function conflictFix(conflicts: Array<MergeConflict & { ref: string }>): string {
  const first = conflicts[0];
  return first
    ? `Keep one side, for example: atmyapp content resolve ${first.ref} --take ours --pointer '${first.pointer}' (or --take theirs).`
    : "Use 'atmyapp content resolve <ref> --take ours|theirs'.";
}

/** `content refresh` and `content resolve`. */
export function renderMerge(result: { dryRun: boolean; space: string; updated: string[]; conflicts: unknown[] }) {
  if (!result.updated.length) console.log(result.dryRun ? "Nothing would change." : `${result.space} is up to date.`);
  for (const ref of result.updated) console.log(`${result.dryRun ? "Would update" : "Updated"} ${ref}`);
}

/** Paths that differ between two JSON values, as JSON pointers. */
export function changedPointers(before: unknown, after: unknown, pointer = ""): string[] {
  const object = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  if (object(before) && object(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((key) =>
      changedPointers(before[key], after[key], `${pointer}/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`),
    );
  }
  return JSON.stringify(before) === JSON.stringify(after) ? [] : [pointer || "/"];
}

/** `content diff`: each changed item and the fields it changes. */
export function renderContentDiff(result: { items: Array<{ ref: string; state: string; before?: unknown; after?: unknown }> }) {
  if (!result.items.length) return console.log(chalk.gray("No local changes."));
  for (const item of result.items) {
    console.log(`${item.state} ${item.ref}`);
    if (item.after === undefined || item.before === undefined) continue;
    for (const pointer of changedPointers(item.before, item.after).slice(0, 20))
      console.log(`  ${pointer}`);
  }
}

/** `stage diff`: the draft compared with published content. */
export function renderStageDiff(result: { items: Array<{ itemKey: string; change: string; fields: Array<{ label: string; change: string }> }> }) {
  if (!result.items.length) return console.log(chalk.gray("The draft matches published content."));
  for (const item of result.items) {
    console.log(`${item.change} ${describeItemKey(item.itemKey)}`);
    for (const field of item.fields) console.log(`  ${field.label}: ${field.change}`);
  }
}

type Problem = { type?: unknown; kind?: unknown; itemKey?: unknown; message?: unknown; code?: unknown };

const text = (value: unknown) => (typeof value === "string" ? value : "");

const conflictKinds: Record<string, string> = {
  "content-changed": "changed in the draft and in published content",
  "source-changed": "the original was changed after it was moved or renamed",
  "target-occupied": "something else was published at the same place",
};

function problemText(problem: Problem): string {
  if (problem.type === "conflict") return conflictKinds[text(problem.kind)] ?? text(problem.kind);
  return text(problem.message) || text(problem.kind) || text(problem.code) || text(problem.type);
}

/** `stage conflicts`: what blocks publishing, with item refs instead of keys. */
export function renderProblems(result: { problems: Problem[] }) {
  if (!result.problems.length) return console.log("No conflicts. The draft can be published.");
  console.log(
    table(
      result.problems.map((problem) => ({
        item: text(problem.itemKey) ? describeItemKey(text(problem.itemKey)) : "",
        problem: problemText(problem),
      })),
      ["item", "problem"],
    ),
  );
  console.error(chalk.gray("  'atmyapp stage commit' merges changes to different fields. Run 'atmyapp stage commit --dry-run' to see which items need a choice."));
}

type Inspection = {
  ready: boolean;
  conflictCount: number;
  problems: Problem[];
  items?: Array<{ itemKey: string; label?: unknown; needsMerge?: boolean }>;
  warnings?: Array<{ path?: unknown; message?: unknown }>;
};

/** `stage commit --dry-run`. */
export function renderInspection(inspection: Inspection) {
  console.log(inspection.ready ? "Ready to publish." : "Not ready to publish.");
  const items = inspection.items ?? [];
  if (items.length)
    console.log(
      table(
        items.map((item) => ({
          item: describeItemKey(item.itemKey),
          label: text(item.label),
          merge: item.needsMerge ? "needs merge" : "",
        })),
        ["item", "label", "merge"],
      ),
    );
  if (inspection.conflictCount) console.log(`${inspection.conflictCount} field conflict(s) need a choice.`);
  for (const problem of inspection.problems)
    console.log(`Problem: ${text(problem.itemKey) ? describeItemKey(text(problem.itemKey)) + ": " : ""}${problemText(problem)}`);
  for (const warning of inspection.warnings ?? []) console.log(`Warning: ${text(warning.path) ? text(warning.path) + " " : ""}${text(warning.message)}`);
}
