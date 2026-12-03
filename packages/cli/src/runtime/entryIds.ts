import { CliError, EXIT } from "./errors";

/**
 * Rules for the ID of a new collection entry. Entry IDs appear in page URLs
 * and storage paths, so they must be one plain URL segment.
 *
 * Keep in sync with ama-shared/src/domain/entryIds.ts (server).
 */
export const MAX_ENTRY_ID_LENGTH = 128;

/** Why `id` can't be the ID of a new entry, or null when it can. */
export function newEntryIdViolation(id: string): string | null {
  if (!id) return "An entry ID cannot be empty.";
  if (id.length > MAX_ENTRY_ID_LENGTH)
    return `An entry ID can be at most ${MAX_ENTRY_ID_LENGTH} characters (this one has ${id.length}).`;
  // Storage keeps one URL-encoded path segment of at most 160 characters.
  if (encodeURIComponent(id).length > 160) return "This entry ID is too long once encoded. Use a shorter ID.";
  if (id === "." || id === "..") return `'${id}' cannot be an entry ID.`;
  // eslint-disable-next-line no-control-regex
  if (/[\s/\\?#%\u0000-\u001f\u007f]/.test(id)) return "An entry ID cannot contain spaces or the characters / \\ ? # %.";
  return null;
}

export function assertNewEntryId(id: string) {
  const violation = newEntryIdViolation(id);
  if (violation)
    throw new CliError("invalid_entry_id", violation, {
      exitCode: EXIT.usage,
      fix: "Use letters, digits, '-', '_' or '.', or leave out --id to get a generated ID.",
    });
}
