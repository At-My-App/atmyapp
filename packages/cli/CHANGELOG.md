# @atmyapp/cli

## 0.9.0

### Minor Changes

- 72229a4: Fix bugs found in CLI end-to-end testing.

  - CLI: drafts and publishing (clean merges saved before publishing, readable conflicts and diffs, `stage update-schema`, local copy updated after `stage commit`), entries (validation on create, `{ id, data }` input, safe entry IDs, warnings for fields the schema doesn't declare), `migrate` (server plan on `--dry-run`, incompatible changes need `--yes`, changes listed), languages, domains, build variables, hosting status (site address, failed builds) and a starter template that reads content from AtMyApp. New projects use the current SDK versions (`@atmyapp/core` 0.8, `@atmyapp/astro` 0.3, `@atmyapp/structure` 0.6).
  - Core: types `_key` on list items, refuses unknown collection names and invalid `limit`/`offset` instead of returning nothing, supports ordering by content fields and quotes filter values safely, and uses schema defaults for documents that aren't published yet.
  - Structure: reports a field that becomes optional as a compatible change.

### Patch Changes

- Updated dependencies [72229a4]
  - @atmyapp/core@0.8.0
  - @atmyapp/structure@0.6.1

## 0.8.0

### Minor Changes

- 3676467: Code stored in AtMyApp: `atmyapp code create`, `code clone`, `code setup-git`, `code push` and `code url`, with `atmyapp git credential` as Git's credential helper (24-hour tokens, no passwords to copy). `--repo` options and `atmyapp.project.json` accept the name of code stored in AtMyApp (`atmyapp:<name>` in the file), and `code ls` shows where each code source is stored.

## 0.7.0

### Minor Changes

- 207e558: The project as a file: `atmyapp export` writes `atmyapp.project.json` (secrets by name, never values), `atmyapp plan` shows what differs and `atmyapp apply` makes the project match, asking for one approval for the whole plan. Nothing is deleted without `--prune`, and sections the file leaves out aren't touched. Team from the CLI: `members invite|role|rm` and `invitations ls|revoke`. Requires the matching AtMyApp server release.
- 207e558: Project setup from the CLI: `code connect github` (one browser step) and `code repos|add|ls|sync|rm`; `projects website connect` for the first website with the repository's suggested settings; `hosting websites|presets`, `env`, `secrets` (values from stdin or an environment variable, never a flag) and `preview create|edit`; `locales add|rm|default|jobs`, `settings images|seo` and `collections edit`; and `forms ls|create|edit|rm|layout` with `forms captcha verify`.

## 0.6.0

### Minor Changes

- fcc986b: One contract for agents and scripts:

  - Exit code `6` now means "needs a person", and `error.details.reason` says why (`confirmation`, `dns`, `browser`, `approval`, `review` or `dashboard`). New exit code `8` means a `--wait` reached its `--timeout` while the work is still running; `details.resume` keeps waiting. `hosting deploy`, `stage preview` and `domains check` use them, and `domains check --wait` reports a missing DNS change as `needs_person`.
  - Every `--timeout` accepts `90s`, `5m` or `1h`, with per-command defaults and limits.
  - `domains add` is safe to run twice (`unchanged: true`) and reports a domain connected to another website as `already_exists`. `domains rm --if-exists` succeeds when there's nothing to remove.
  - `--project <id>` replaces `--project-id` (which still works).
  - Requests carry an `X-AtMyApp-Agent` label when Claude Code runs the CLI, or as set with `ATMYAPP_AGENT`.
  - `snapshot` takes the standard connection options and `--json`; `-t`, `-u` and `-p` still work for now. `snapshot download` no longer deletes its own download before extracting it.
  - `migrate` and `migrate-status` take `--project`, `--url` and `--token`, and use a browser login for the same project.
  - `upload` and `generate` are deprecated in favour of `files put` and the content commands.

- fcc986b: Approvals: with a browser login or personal token, risky actions wait for your approval on your phone, in the dashboard or at a link, then continue on their own. Running the same command again finds the same request, and an action that already ran is reported with `replayed: true` instead of repeating. New common options `--no-wait` and `--approval-timeout`, `hosting deploy --no-promote` for build-only releases, and `keys create --replace` to replace a key whose secret was lost.
- fcc986b: Daily work from the CLI: `submissions ls|show|files|stats|export|update` for the form inbox (one result per ID, safe to rerun, visitor content marked untrusted), `analytics` and `links` for website traffic, Google search phrases and short links, `preview` to check and control the preview server, and `hosting previews` for preview builds and share links. Durations also accept days (`7d`).
- fcc986b: `atmyapp domains` manages custom domains from the terminal: `ls`, `show [--debug] [--records-text]`, `add <hostname>`, `edit`, `check [--wait]` and `rm`. Every result includes `setup`: the phase, every DNS record to add, issues with fixes, and next steps. Reading needs `hosting.read`; changes need `hosting.deploy`.

  `stage preview` now reports `state` (`ready`, `starting`, `error`, `ended` or `unknown`). With `--wait [--timeout 3m]` it waits until the preview server is ready, and retries once if it fails to start, instead of returning a link that still shows a loading page.

  `use --token <key>` no longer needs `--url` for production projects: the key names its project. `space create` now switches to the new space; pass `--no-use` to stay on the current one.

- fcc986b: Personal access across projects:

  - `atmyapp login` can reach all your projects, chosen organisations or chosen projects, as you pick on the browser page. `--preset everything|developer|editor|read-only` asks for a preset; without one the login is read-only. Logins last 90 days, renew while in use (the CLI saves the new expiry), and end after a year at most.
  - New `projects ls`, `projects show`, `projects use <id|name>`, `projects create <name> --org <org> [--use]` (safe to run twice) and `orgs ls [--can-create]`.
  - New `atmyapp status`: websites, domains needing attention, open drafts and next steps; parts the credential can't read are marked unavailable.
  - Commands choose their project from `--project`, `ATMYAPP_PROJECT_ID`, `.ama/session.json`, then the project last chosen with `projects use`.
  - Personal tokens (`ama_pt_…`, from Account → Personal tokens) work like a login when set as `ATMYAPP_CLI_KEY`.
  - `whoami` shows the credential kind, its reach and expiry, even before a project is chosen.
  - `keys create --preset ci-deploy|ci-content|forms-feed|read-only`.

### Patch Changes

- fcc986b: Safer retries and downloads: inbox changes and deploys get their own operation IDs, so an interrupted run resumes the same action while the next run is a new one (read, unread, read again all apply; `--command-id` replaces `--note-id`). Erasing asks one approval per form and keeps the approval link (exit 6). Resume instructions never include a `--token`. `snapshot download` refuses unsafe folders and keeps the previous snapshot when extraction fails. `projects create` finds a project an interrupted run created, even on the last free slot.

## 0.5.0

### Minor Changes

- 9be0ddb: Read the project from the terminal or a coding agent: `atmyapp whoami`, `doctor`, `schema show`, `content ls|get|pull`, `entries ls|get`, `assets get` and `locales status`. Content is named the same way everywhere (`doc:home@de#/hero/title`, `entry:posts/8f2a`), reads show the stored, delivered, overlay or effective view, and `content pull` keeps a local copy in `.ama/content` that later pulls update with only what changed.

  Every command now reads `ATMYAPP_CLI_URL` and `ATMYAPP_CLI_KEY`, prints `{ ok, data }` or `{ ok, error: { code, message, fix } }` with `--json`, uses documented exit codes, and never waits for input without a terminal. `atmyapp help --json` describes every command.

  Fixes: `atmyapp snapshot` used a fixed server instead of the session's; `atmyapp init` no longer tries to create a website API key with the CLI key (it prints where to create one).

- c02fca9: Add repeatable `entries ls --where` filters and keyset cursors for remote collections. Older cursors remain valid, and unfiltered listings still work with an older AtMyApp server.
- 0cf224a: Merge published changes into local spaces and stage files and attachments with resumable named uploads.
- 43e57cb: Edit AtMyApp content in local spaces, validate it, and submit named drafts for dashboard review. The local SDK applies space-specific file and translation deletions.
- df2bed2: Add scoped browser login, named draft publishing, website deployment and release commands, and project key management.
- f3f951c: Edit translations from source-checked segments or a merged local view. Share locale overlays and source history across CLI, SDK, and server workflows.
- e5e210b: `atmyapp submissions tail [type]` follows form submissions as they arrive: received ones with their environment, sender and a snippet; rejected ones with the reason; and inbox changes. `--json` prints NDJSON for scripts. Live visitor data is hidden unless `--include-live-data` is passed; test and local submissions always show in full.

### Patch Changes

- e5e210b: The `astro-tailwind` starter registers the `atmyapp()` integration (without it, builds failed to resolve `virtual:atmyapp/config`), depends on the current `@atmyapp/astro`, `@atmyapp/core` and `@atmyapp/structure`, and its `.env.example` uses `ATMYAPP_API_URL` with the content host. `atmyapp init` now prints `ATMYAPP_API_URL` with the content (`edge`) host instead of the CLI URL, and the generated client prefers it. `atmyapp --version` reports the installed version.
- 8f60f5a: Local mode images and files now load in the browser: the Astro dev server serves `.ama/content` at `/__atmyapp/content/`, and the client returns URLs on that route (set `ATMYAPP_LOCAL_ASSET_BASE` with other frameworks) instead of `file://` URLs, which browsers refuse on web pages. `$file` values that point outside the local store are no longer turned into URLs. Incremental `content pull` now hard-links unchanged files instead of copying the whole local copy.
- Updated dependencies [03686a1]
- Updated dependencies [8f60f5a]
- Updated dependencies [9be0ddb]
- Updated dependencies [43e57cb]
- Updated dependencies [f3f951c]
- Updated dependencies [e5e210b]
- Updated dependencies [9be0ddb]
  - @atmyapp/core@0.7.0
  - @atmyapp/structure@0.6.0

## 0.4.0

### Minor Changes

- 6f364cd: Confirming a migration plan approves its content warnings; the CLI sends that approval with the apply request. Each migration is recorded in `.ama/migrations/<operationId>.json` with its target, branch, compiled schema, operations and clears (never the token). `migrate-status` and `--reconcile` use exactly what was applied and refuse a session that points at another project or branch. With `--json`, stdout holds exactly one JSON document, also on failure, and logs go to stderr.

### Patch Changes

- Updated dependencies [6f364cd]
  - @atmyapp/core@0.6.0
  - @atmyapp/structure@0.5.0

## 0.3.0

### Minor Changes

- d6d295e: Persist the normalized canonical schema directly from the CLI. Preserve paths and field metadata, remove generated audit timestamps from schema output, reject colliding aliases and unsupported versions, and expose deterministic contract serialization. Public submission schemas no longer accept secret literals; configure those on the server. The CLI includes TypeScript as a runtime dependency and accurately reports that removed-column values are retained.
- d6d295e: Plan schema migrations against the target environment's content and apply exactly the reviewed plan. The CLI plans, confirms (`--yes` for CI), and applies with a plan digest and a durable operation ID, and adds `--operations` (renameField, backfillField), `--branch`, `--json` and `atmyapp migrate-status [--reconcile]`. The structure planner reports required-ness, enum, bound, format, rename, kind and path changes and exposes `validateMigrationOperations` and `applyMigrationOperations`. Legacy artifacts carrying `version: 1` are read as legacy, `isAssignedOnSave` identifies server-assigned order and sourced slug values, and JSON Schema `integer` columns read as whole numbers.

### Patch Changes

- Updated dependencies [d6d295e]
- Updated dependencies [d6d295e]
- Updated dependencies [d6d295e]
  - @atmyapp/structure@0.4.0
  - @atmyapp/core@0.5.0

## 0.2.3

### Patch Changes

- Updated dependencies [fb461ae]
  - @atmyapp/structure@0.3.0
  - @atmyapp/core@0.4.0

## 0.2.2

### Patch Changes

- Updated dependencies [0560083]
- Updated dependencies [0560083]
  - @atmyapp/core@0.3.0

## 0.2.1

### Patch Changes

- Updated dependencies [a742a81]
  - @atmyapp/structure@0.2.0
  - @atmyapp/core@0.2.0

## 0.2.0

### Minor Changes

- 83e59fc: Add the AtMyApp project creator with an Astro, Tailwind CSS, and AtMyApp starter template. Also allow `atmyapp migrate --dry-run` to run before a project session is configured.

## 0.1.5

### Patch Changes

- 8803c37: Move AtMyApp packages into the public monorepo release pipeline.
- Updated dependencies [8803c37]
  - @atmyapp/structure@0.1.4
  - @atmyapp/core@0.1.4
