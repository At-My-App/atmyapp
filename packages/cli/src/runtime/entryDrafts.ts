import { randomUUID } from "node:crypto";
import type { Placement } from "@atmyapp/structure";
import { assertDraftValid, entryValueIssues } from "./compile";
import { assertNewEntryId } from "./entryIds";
import { CliError, EXIT } from "./errors";
import { editLocalContent, itemKey, record, type WorkingCopy } from "./workingCopy";

export async function editEntry(input: {
  work: WorkingCopy;
  collection: string;
  entryId?: string;
  data?: unknown;
  replace?: boolean;
  create?: boolean;
  remove?: boolean;
  dryRun?: boolean;
}) {
  const definition = input.work.schema.collection(input.collection);
  const creating = input.create || input.entryId === undefined;
  // `entries get --json` and pulled entry files wrap fields as { id, data }.
  const wrapped = !input.remove && entryWrapper(input.data, "data" in definition.fields);
  const entryId = input.entryId ?? (creating && wrapped && typeof wrapped.id === "string" ? wrapped.id : randomUUID());
  if (creating) {
    if (entryId === "_new")
      throw new CliError("invalid_entry_id", "'_new' is reserved. Use another entry ID.", { exitCode: EXIT.usage });
    assertNewEntryId(entryId);
  }
  const ref = { kind: "entry" as const, name: input.collection, entryId };
  if (input.remove)
    return {
      ...(await editLocalContent({ work: input.work, ref, remove: true, dryRun: input.dryRun })),
      entryId,
      action: "delete" as const,
      warnings: [],
    };
  const data = wrapped ? wrapped.data : input.data;
  if (!record(data))
    throw new CliError("invalid_content", "Entry data must be a JSON object.", { exitCode: EXIT.validation });
  const warnings: Array<{ code: string; message: string }> = [];
  const replace = creating || !!input.replace;
  const edited = await editLocalContent({
    work: input.work,
    ref,
    dryRun: input.dryRun,
    existence: creating ? "new" : "existing",
    replaceData: replace,
    edit: (base) => {
      if (!replace && record(base)) {
        for (const [key, value] of Object.entries(data)) {
          const previous = base[key];
          if (record(previous) && record(value) && Object.keys(previous).some((field) => !(field in value))) {
            warnings.push({
              code: "partial_nested_object",
              message: `'${key}' replaces the whole nested object. Include every field you want to keep.`,
            });
          }
        }
        return checked({ ...base, ...data });
      }
      return checked(data);
    },
  });
  if (wrapped)
    warnings.push({ code: "unwrapped_entry", message: "Saved the fields under 'data' of the { id, data } wrapper." });
  return { ...edited, entryId, action: creating ? ("create" as const) : ("update" as const), warnings };

  /** Refuse values the push would refuse; keep the other issues as warnings. */
  function checked(value: Record<string, unknown>) {
    const issues = entryValueIssues(input.work, ref, value);
    assertDraftValid(issues);
    for (const issue of issues) warnings.push({ code: issue.code, message: `${issue.ref}${issue.pointer}: ${issue.message}` });
    return value;
  }
}

/** The fields of an `{ id, data }` entry wrapper, when `value` is one. */
function entryWrapper(value: unknown, hasDataField: boolean): { id?: unknown; data: Record<string, unknown> } | null {
  if (hasDataField || !record(value) || !record(value.data)) return null;
  const wrapperKeys = new Set(["id", "data", "created", "updated", "createdAt", "updatedAt"]);
  return Object.keys(value).every((key) => wrapperKeys.has(key)) ? { id: value.id, data: value.data } : null;
}

export async function moveEntry(input: {
  work: WorkingCopy;
  collection: string;
  entryId: string;
  placement: Placement;
  field?: string;
  dryRun?: boolean;
}) {
  const definition = input.work.schema.collection(input.collection);
  const order = Object.entries(definition.fields)
    .filter(([, value]) => value.kind === "order")
    .map(([field]) => field);
  const field = input.field ?? (order.length === 1 ? order[0] : undefined);
  if (!field || !order.includes(field))
    throw new CliError(
      "invalid_order_field",
      order.length
        ? `Choose an order field with --field (${order.join(", ")}).`
        : "This collection has no order field.",
      { exitCode: EXIT.usage },
    );
  const ref = { kind: "entry", name: input.collection, entryId: input.entryId } as const;
  const items = input.work.itemStates();
  function exists(entryId: string) {
    const coordinate = { ...ref, entryId };
    const local = items.find((item) => item.key === itemKey(coordinate));
    return !local?.deleted && !!(input.work.published(coordinate).fingerprint || local?.staged);
  }
  if (!exists(input.entryId))
    throw new CliError("not_found", "Move an entry that has already been saved.", { exitCode: EXIT.usage });
  if ("entryId" in input.placement && (input.placement.entryId === input.entryId || !exists(input.placement.entryId)))
    throw new CliError("invalid_anchor", "Choose another saved entry in this collection.", { exitCode: EXIT.usage });
  return editLocalContent({ work: input.work, ref, dryRun: input.dryRun, placement: { field, ...input.placement } });
}
