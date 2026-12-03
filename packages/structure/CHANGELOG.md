# @atmyapp/structure

## 0.6.1

### Patch Changes

- 72229a4: Fix bugs found in CLI end-to-end testing.

  - CLI: drafts and publishing (clean merges saved before publishing, readable conflicts and diffs, `stage update-schema`, local copy updated after `stage commit`), entries (validation on create, `{ id, data }` input, safe entry IDs, warnings for fields the schema doesn't declare), `migrate` (server plan on `--dry-run`, incompatible changes need `--yes`, changes listed), languages, domains, build variables, hosting status (site address, failed builds) and a starter template that reads content from AtMyApp. New projects use the current SDK versions (`@atmyapp/core` 0.8, `@atmyapp/astro` 0.3, `@atmyapp/structure` 0.6).
  - Core: types `_key` on list items, refuses unknown collection names and invalid `limit`/`offset` instead of returning nothing, supports ordering by content fields and quotes filter values safely, and uses schema defaults for documents that aren't published yet.
  - Structure: reports a field that becomes optional as a compatible change.

## 0.6.0

### Minor Changes

- f3f951c: Edit translations from source-checked segments or a merged local view. Share locale overlays and source history across CLI, SDK, and server workflows.
- 9be0ddb: Export `mergeVariantOverlay`, which applies a translation overlay to its source content the way the server does (list items matched by `_key`).

## 0.5.0

### Minor Changes

- 6f364cd: Collection reads keep the server's `previewApproximate` flag: `dataWithMeta` results carry it, `onPreviewApproximate` is called (a console warning by default), and `strictPreview` turns an approximate preview into a failed request that follows `errorPolicy`. The structure package adds `pruneDeletedItemTranslations`, which drops translations of source items that were deleted, and `validateLocalizedOverlayFields`, which reports translated values for fields that are not localized (`not-localizable`).

## 0.4.0

### Minor Changes

- d6d295e: Persist the normalized canonical schema directly from the CLI. Preserve paths and field metadata, remove generated audit timestamps from schema output, reject colliding aliases and unsupported versions, and expose deterministic contract serialization. Public submission schemas no longer accept secret literals; configure those on the server. The CLI includes TypeScript as a runtime dependency and accurately reports that removed-column values are retained.
- d6d295e: Plan schema migrations against the target environment's content and apply exactly the reviewed plan. The CLI plans, confirms (`--yes` for CI), and applies with a plan digest and a durable operation ID, and adds `--operations` (renameField, backfillField), `--branch`, `--json` and `atmyapp migrate-status [--reconcile]`. The structure planner reports required-ness, enum, bound, format, rename, kind and path changes and exposes `validateMigrationOperations` and `applyMigrationOperations`. Legacy artifacts carrying `version: 1` are read as legacy, `isAssignedOnSave` identifies server-assigned order and sourced slug values, and JSON Schema `integer` columns read as whole numbers.
- d6d295e: Add shared draft/publication validation with stable issue codes and severities, explicit nullability, creation-only normalization, stable object-list identities, strict schema checks, and a testing corpus export. Reject ambiguous identity/union normalization instead of guessing, preserve delivery keys and generated item types, include singleton references in integrity snapshots, and make website settings types reflect their optional stored fields. Publication editorial acceptance must be bound to an exact human-reviewed state by the server.

## 0.3.0

### Minor Changes

- fb461ae: Replace experimental Astro metadata with framework-independent Website settings. Share the schema, defaults, title and social resolution, and basic homepage structured data. Support managed image references and explicit removal. Astro uses the neutral system-config endpoint and renders server-generated browser and phone icon URLs.

  This changes the experimental configuration path and removes the framework parameter from system-config reads. Coordinate the AMA backend update and initialize Website settings; no migration is provided. Page title overrides support `titleMode="absolute"`. AI enrichment remains a subsequent feature.

## 0.2.0

### Minor Changes

- a742a81: Add order fields and improve reference and slug handling for managed content schemas.

## 0.1.4

### Patch Changes

- 8803c37: Move AtMyApp packages into the public monorepo release pipeline.
