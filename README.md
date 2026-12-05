# BugTrail

> A local-first bug trail that links a failing test, issue, commit and owner into one offline record — and ends with the exact next command to run.

![BugTrail desktop web UI](docs/screenshots/desktop.png)
![BugTrail mobile web UI](docs/screenshots/mobile.png)

BugTrail keeps every bug record in your repo (`.bugtrail/trail.json`), so it works offline, branches and merges with your code, and never locks you into a vendor. Each record links:

**failing test → issue → commit → owner → repro command**

…and the repro command is generated for you and can be run with one click (CLI, web UI, or VS Code).

## Why BugTrail

Most bug trackers stop at "here is a description of a problem." BugTrail ends at "here is the exact command that reproduces it, and here is who owns it."

| Tool | What it does well | Where BugTrail differs |
| --- | --- | --- |
| **git-bug** | Git-backed issue tracker, works offline | BugTrail adds failing-test/commit/owner linkage and a *generated, runnable* repro command instead of only a git-backed tracker |
| **driusan/bug** | Structured trail with machine-readable links | BugTrail's trail is a validated schema with a link engine and one-click repro, not just plaintext issue folders |
| **MantisBT** | Mature, self-hosted issue tracking | BugTrail needs no server or database — bugs live in the repo and branch with code |
| **bugsink** | Local-first error capture | BugTrail is repo-native rather than SaaS-first: the trail is a versioned JSON file that travels with your commits |
| **Generic bug trackers** | Issue lists and boards | BugTrail ends in a one-click repro command and offers VS Code + local web surfaces, not just a generic issue list |

## Features

- **Local-first** — the trail lives in `.bugtrail/` inside your repo: no server, no database, no SaaS, no vendor lock-in.
- **One-click repro** — every record carries the exact command that reproduces the bug (`npx vitest run …`, a script, or a CLI call), detected from your `package.json`. Run it from the CLI, the web UI, or the command palette; a passing repro automatically marks the record **fixed**.
- **Full linkage** — failing test → issue → commit → owner → repro command, with commit hash and blame author auto-derived from git.
- **Git-native** — records are plain JSON in the repo, so they work offline and branch/merge with your code.
- **Three surfaces, one engine** — CLI, local web UI, and VS Code extension all share `@bugtrail/core`.
- **Export / import / sync** — JSON backup plus markdown/JSON exports for any issue tracker.

### Packages

| Package | What it is |
| --- | --- |
| `@bugtrail/core` | Schema + validation, git adapter (root/commit/blame/log/status), test-runner adapter, storage, repro engine, link engine, sync/export/import |
| `@bugtrail/cli` | `bugtrail` CLI: `init`, `add`, `link`, `list`, `show`, `repro`, `export`, `import`, `sync` |
| `@bugtrail/web` | Local web UI + JSON API served by Node (`bugtrail-web`) |
| `bugtrail-vscode` | VS Code extension: tree view, status bar, command-palette actions |
| `@bugtrail/integration` | Cross-package integration tests (CLI bin, git adapter, web server, extension core) |

## Install and run

Requirements: **Node.js 18+** (uses `node:` built-ins and ESM) and **git** on your `PATH`.

```bash
npm install          # installs all workspaces
npm run build        # builds @bugtrail/core first, then every package
```

### CLI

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

# List / filter / show (ids are 8-char UUID prefixes; `show a1b2` works)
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

### Web UI

```bash
npm run web                       # serves http://127.0.0.1:<random-port>/
npm run web -- --port 4321        # fixed port
npm run web -- --cwd /path/to/repo
```

`bugtrail-web` is git-native: if the target folder is not inside a git repository it exits with a clear error (exit code 1) telling you to `git init` or pass `--cwd <path>`, instead of silently serving an empty trail.

The UI lists records with search + status/owner filters, shows a detail view, and has a one-click **Run repro** button. The same server exposes a JSON API:

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/records?status=&owner=&q=` | GET | List/filter records (+ available owners/statuses) |
| `/api/records/:id` | GET | One record |
| `/api/records/:id/repro` | POST | Run the repro, update `lastResult`/`lastRunAt`, mark fixed on pass |
| `/api/records/:id/status` | POST | Update status (`{"status": "open\|reproducing\|fixed\|wontfix"}`) |

### VS Code extension

1. Open this repo in VS Code and press **F5** (*Run → Start Debugging*) to launch an **Extension Development Host**.
2. In the host window, open any folder that has a `.bugtrail/` trail (or run `bugtrail init` there first).

You get an Explorer sidebar **BugTrail** tree (status icons per record), a `$(bug) BugTrail: N open` status bar item, and four command-palette actions: **Add Bug**, **Show Bug**, **Run Repro**, **Refresh**.

To install it as a real extension: `npm run build`, then `cd packages/vscode-extension && npm pack` (the tarball is gitignored — rebuild it, never commit it), then *Extensions → ⋯ → Install from VSIX…* or `code --install-extension bugtrail-vscode-0.1.0.tgz`.

## Tests

```bash
npm test                                  # full suite (60 passing, 1 skipped)
npm run typecheck                         # tsc --noEmit across the workspace

npx vitest run packages/core              # core unit tests
npx vitest run packages/cli               # CLI tests
npx vitest run packages/web               # web server + CLI tests
npx vitest run packages/vscode-extension  # extension tests (vscode stubbed)
npx vitest run packages/integration       # cross-package integration tests
```

Integration tests cover all four surfaces end-to-end: the git adapter, the CLI in-process and as a real subprocess, the web server (static UI + API + repro), and the VS Code extension core (including a real `activate()` smoke test). Tests create temporary git repos in the OS temp folder and clean up after themselves.

> Note: `packages/core/test/smoke.test.ts` contains an intentionally failing smoke test from step 1 of the plan; it is tagged `it.skip` so `npm test` is green. Run it explicitly with `npx vitest run --testNamePattern "fails intentionally"` if you want to see it fail.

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

## Turning BugTrail into your own VS Code plugin

The extension is deliberately thin — a UI shell over `@bugtrail/core` — so the same engine can power any plugin or surface:

1. **Reuse the engine**: `@bugtrail/core` is a plain ESM package with no UI dependencies. Import it from any Node/TypeScript code:
   ```ts
   import { loadTrail, addRecord, buildTrailRecord, runRepro, updateRecord } from '@bugtrail/core';
   ```
2. **Copy `packages/vscode-extension/`** as your starting point. Its `package.json` declares the commands, the `bugtrail.trail` tree view, and activation events; `src/extension.ts` wires them to core calls; `src/treeProvider.ts` renders records.
3. **Swap the UI, keep the data**: any surface (tree view, webview, status bar, notebook, terminal widget) only needs `loadTrail(root)` + `runRepro(rec, root)` + `updateRecord(root, id, patch)` to be fully functional.
4. **Add your own commands**: register them in `activate()` with `vscode.commands.registerCommand`, and declare them under `contributes.commands` in `package.json`.
5. **Package**: `npm run build` then `npx @vscode/vsce package` (or `npm pack`) inside the extension folder, and install the resulting `.vsix`/`.tgz` with *Install from VSIX…* or `code --install-extension`.

## License

MIT