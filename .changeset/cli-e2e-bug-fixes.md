---
"@atmyapp/cli": minor
"@atmyapp/core": minor
"@atmyapp/structure": patch
---

Fix bugs found in CLI end-to-end testing.

- CLI: drafts and publishing (clean merges saved before publishing, readable conflicts and diffs, `stage update-schema`, local copy updated after `stage commit`), entries (validation on create, `{ id, data }` input, safe entry IDs, warnings for fields the schema doesn't declare), `migrate` (server plan on `--dry-run`, incompatible changes need `--yes`, changes listed), languages, domains, build variables, hosting status (site address, failed builds) and a starter template that reads content from AtMyApp. New projects use the current SDK versions (`@atmyapp/core` 0.8, `@atmyapp/astro` 0.3, `@atmyapp/structure` 0.6).
- Core: types `_key` on list items, refuses unknown collection names and invalid `limit`/`offset` instead of returning nothing, supports ordering by content fields and quotes filter values safely, and uses schema defaults for documents that aren't published yet.
- Structure: reports a field that becomes optional as a compatible change.
