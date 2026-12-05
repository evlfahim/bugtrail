# BugTrail

> A local-first bug trail that links a failing test, issue, commit and owner into one offline record — and ends with the exact next command to run.

BugTrail keeps every bug record in your repo (`.bugtrail/trail.json`), so it works offline, branches and merges with your code, and never locks you into a vendor. Each record links:

**failing test → issue → commit → owner → repro command**

…and the repro command is generated for you and can be run with one click (CLI, web UI, or VS Code).

## Why BugTrail

- **Local-first**: the trail lives in `.bugtrail/` inside your repo — no server, no database, no SaaS.
- **Ends in a command**: every record carries the exact command that reproduces the bug (`npm test -- path/to/test`, `npx vitest run …`, etc.), detected from your `package.json`.
- **Git-native**: records are linked to the current commit and blame author automatically, so they travel with branches and merges.
- **One engine, three surfaces**: CLI, local web UI and VS Code extension all share `@bugtrail/core`.

## Packages

| Package | What it is |
| --- | --- |
| `@bugtrail/core` | Schema + validation, git adapter (root/commit/blame/log/status), test-runner adapter, storage, repro engine, link engine, sync/export/import |
| `@bugtrail/cli` | `bugtrail` CLI: `init`, `add`, `link`, `list`, `show`, `repro`, `export`, `import`, `sync` |
| `@bugtrail/web` | Local web UI + JSON API served by Node (`bugtrail-web`) |
| `bugtrail-vscode` | VS Code extension: tree view, status bar, command-palette actions |
| `@bugtrail/integration` | Cross-package integration tests (CLI bin, git adapter, web server, extension core) |

## Requirements

- Node.js 18+ (uses `node:` built-ins and ESM)
- `git` on your `PATH` (BugTrail shells out to git for commit/owner/blame data)

## Setup

```bash
npm install          # installs all workspaces
npm run build        # builds @bugtrail/core first, then every package
npm test             # full test suite (60 passing, 1 skipped)
npm run typecheck    # tsc --noEmit across the workspace
```

> Note: `packages/core/test/smoke.test.ts` contains an intentionally failing smoke test from step 1 of the plan; it is tagged `it.skip` so `npm test` is green. Run it explicitly with `npx vitest run --testNamePattern "fails intentionally"` if you want to see it fail.

## CLI usage

Run from any folder inside a git repo (BugTrail resolves the repo root automatically).

```bash
# Initialize .bugtrail/trail.json in the current repo
npm run bugtrail -- init

# Add a record — commit + owner are auto-linked from git HEAD
npm run bugtrail -- add \
  --title "Login fails with 500" \
  --test-name "login returns 500" \
  --test-file src/auth/login.test.ts \
  --issue "#123" --issue-url https://example.org/issues/123 \
  --owner "Ada" --owner-email ada@example.org \
  --tag auth --tag regression

# Fill missing commit/owner/repro refs on an existing record
npm run bugtrail -- link <id>

# List / filter / show
npm run bugtrail -- list
npm run bugtrail -- list --status open --owner Ada
npm run bugtrail -- show <id>

# One-click repro: generates the exact command, runs it, records pass/fail.
# A passing repro automatically marks the record "fixed".
npm run bugtrail -- repro <id>
npm run bugtrail -- repro <id> --timeout 60000

# Export / import / sync
npm run bugtrail -- export --format backup --out backup.json
npm run bugtrail -- export --format tracker-md          # markdown issue list for any tracker
npm run bugtrail -- export --format tracker-json        # JSON array of tracker issues
npm run bugtrail -- import backup.json --mode merge     # or --mode replace
npm run bugtrail -- sync --out-dir out                  # writes backup.json + tracker.md + tracker.json
```

Record ids are 8-char prefixes of a UUID; every command accepts a unique prefix (`show a1b2` works).

## Web UI

```bash
npm run web                       # serves http://127.0.0.1:<random-port>/
npm run web -- --port 4321        # fixed port
npm run web -- --cwd /path/to/repo
```

`bugtrail-web` is git-native: if the target folder is not inside a git repository it exits with a clear error (exit code 1) telling you to `git init` or pass `--cwd <path>` to a folder inside an existing repo, instead of silently serving an empty trail.

The UI lists records with search + status/owner filters, shows a detail view, and has a one-click **Run repro** button. The same server exposes a JSON API:

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/records?status=&owner=&q=` | GET | List/filter records (+ available owners/statuses) |
| `/api/records/:id` | GET | One record |
| `/api/records/:id/repro` | POST | Run the repro, update `lastResult`/`lastRunAt`, mark fixed on pass |
| `/api/records/:id/status` | POST | Update status (`{"status": "open\|reproducing\|fixed\|wontfix"}`) |

## VS Code extension

The extension is a thin UI over `@bugtrail/core` — the same engine the CLI and web UI use.

### Run it in development

1. Open this repo in VS Code.
2. `npm install && npm run build` (builds core, then the extension into `packages/vscode-extension/dist/`).
3. Press **F5** (or *Run → Start Debugging*) to launch an **Extension Development Host**.
4. In the new window, open any folder that has a `.bugtrail/` trail (or run `bugtrail init` there first).

### Install it as a real extension

1. Build: `npm run build`.
2. Package the extension folder: `cd packages/vscode-extension && npm pack` (produces a `.tgz`; the tarball is gitignored — rebuild it, never commit it).
3. In VS Code: *Extensions → ⋯ → Install from VSIX…* — or install the `.tgz` via `code --install-extension bugtrail-vscode-0.1.0.tgz`.
4. The extension activates on startup (`onStartupFinished`) and reads `.bugtrail/trail.json` from your workspace root.

### Activation smoke check

Automated: `packages/vscode-extension/test/activation.test.ts` exercises the real `activate()` entry point against a stubbed `vscode` API and asserts that the tree view is created, all four commands (`bugtrail.add/show/repro/refresh`) are registered, the status bar shows the open-record count, and subscriptions dispose cleanly. Run it with:

```bash
npx vitest run packages/vscode-extension/test/activation.test.ts
```

Manual check in a real VS Code host (recommended once per release):

1. `npm install && npm run build`
2. Open this repo in VS Code and press **F5** (Extension Development Host).
3. In the host window open any folder with a `.bugtrail/` trail (or run `bugtrail init` there).
4. Confirm: the **BugTrail** view appears in the Explorer sidebar, the status bar shows `$(bug) BugTrail: N open`, and `BugTrail: Refresh` from the command palette updates it. If any of these fail, the extension did not activate — check the host's *Developer: Show Logs…* output for `Activating extension 'bugtrail.bugtrail'` errors.

### What you get

- **Explorer sidebar → BugTrail view**: every record with a status icon (🐛 open, spinning fixed-in-progress, ✓ fixed). Click a record to open its detail.
- **Status bar**: `$(bug) BugTrail: N open` — click to refresh.
- **Command palette**:
  - `BugTrail: Add Bug` — prompts for title, failing test name and issue id, then writes a fully-linked record (commit + owner auto-derived from git).
  - `BugTrail: Show Bug` — quick-pick a record (or click one in the tree) and open a read-only detail document.
  - `BugTrail: Run Repro` — runs the record's repro command with progress notification, stores the result, and marks the bug **fixed** if the repro passes.
  - `BugTrail: Refresh` — reload the trail.

### Turning BugTrail into your own VS Code plugin

The extension is deliberately thin so you can fork it into a plugin for your own tooling:

1. **Reuse the engine**: `@bugtrail/core` is a plain ESM package with no UI dependencies. Import it from any Node/TypeScript code:
   ```ts
   import { loadTrail, addRecord, buildTrailRecord, runRepro, updateRecord } from '@bugtrail/core';
   ```
2. **Copy `packages/vscode-extension/`** as your starting point. Its `package.json` declares the commands, the `bugtrail.trail` tree view, and activation events; `src/extension.ts` wires them to core calls; `src/treeProvider.ts` renders records.
3. **Swap the UI, keep the data**: any surface (tree view, webview, status bar, notebook, terminal widget) only needs `loadTrail(root)` + `runRepro(rec, root)` + `updateRecord(root, id, patch)` to be fully functional.
4. **Add your own commands**: register them in `activate()` with `vscode.commands.registerCommand`, and declare them under `contributes.commands` in `package.json`.
5. **Package**: `npm run build` then `npx @vscode/vsce package` (or `npm pack`) inside the extension folder, and install the resulting `.vsix`/`.tgz` with *Install from VSIX…* or `code --install-extension`.

## Trail record format

Records live in `.bugtrail/trail.json` (versioned, validated on every read/write):

```json
{
  "version": 1,
  "records": [
    {
      "id": "a1b2c3d4",
      "title": "Login fails with 500",
      "status": "open",
      "test": { "name": "login returns 500", "file": "src/auth/login.test.ts", "command": "npx vitest run src/auth/login.test.ts" },
      "issue": { "id": "#123", "url": "https://example.org/issues/123" },
      "commit": { "hash": "9f2a…", "message": "fix: token refresh", "author": "Ada", "date": "2026-12-01T10:00:00Z" },
      "owner": { "name": "Ada", "email": "ada@example.org" },
      "repro": { "command": "npx vitest run src/auth/login.test.ts", "lastResult": "fail", "lastRunAt": "2026-12-05T12:00:00Z" },
      "tags": ["auth", "regression"],
      "createdAt": "2026-12-01T10:05:00Z",
      "updatedAt": "2026-12-05T12:00:00Z"
    }
  ]
}
```

Statuses: `open`, `reproducing`, `fixed`, `wontfix`. A passing repro run automatically flips a record to `fixed`.

## Development

```bash
npm test                                  # everything (builds core first)
npx vitest run packages/core              # core unit tests
npx vitest run packages/cli               # CLI tests
npx vitest run packages/web               # web server tests
npx vitest run packages/vscode-extension  # extension tests (vscode stubbed)
npx vitest run packages/integration       # cross-package integration tests
```

Integration tests cover all four surfaces end-to-end: the git adapter, the CLI in-process and as a real subprocess, the web server (static UI + API + repro), and the VS Code extension core. Tests create temporary git repos in the OS temp folder and clean up after themselves.

## License

MIT