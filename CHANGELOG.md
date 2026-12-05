# Changelog

All notable changes to this project are documented in this file.

## [0.1.0]

Initial release of BugTrail — a local-first bug trail that links a failing test, issue, commit and owner into one offline record and ends with the exact next command to run.

### Core (`@bugtrail/core`)
- Versioned, validated trail schema stored in `.bugtrail/trail.json` inside the repo (local-first, no server or database).
- Git adapter: repo-root resolution, current commit, blame/log lookup, and status — commit hash and blame author are auto-derived for every record.
- Test-runner adapter that captures failing test name, file, command and output.
- Repro engine that generates the exact failing command (detected from `package.json`) and runs it with pass/fail results; a passing repro automatically marks the record `fixed`.
- Link engine connecting failing test → issue → commit → owner → repro command in a single trail record.
- Sync/export/import: JSON backup, markdown and JSON exports for external issue trackers, and merge/replace import.

### CLI (`@bugtrail/cli`)
- `bugtrail init`, `add`, `link`, `list`, `show`, `repro`, `export`, `import`, `sync`.
- Record ids are 8-char UUID prefixes; every command accepts a unique prefix.
- Numeric flags (e.g. `--timeout`) are validated — non-integer values fail with a clear error and non-zero exit.

### Web UI (`@bugtrail/web`)
- Local web UI served by Node: record list with search and status/owner filters, detail view, and a one-click **Run repro** button.
- JSON API (`/api/records`, `/api/records/:id`, `/api/records/:id/repro`, `/api/records/:id/status`).
- Git-native: fails with a clear message and exit code 1 when run outside a git repository.

### VS Code extension (`bugtrail-vscode`)
- Explorer sidebar tree view with per-record status icons.
- Status bar item showing the open-record count.
- Command palette actions: **Add Bug**, **Show Bug**, **Run Repro**, **Refresh**.
- Thin UI over `@bugtrail/core`, so the same engine powers the CLI and web UI and can be reused in other plugins.

### Testing & docs
- Vitest suite across all packages (60 passing, 1 skipped), including cross-package integration tests that exercise the git adapter, the real CLI binary, the web server, and the extension's real `activate()` entry point against a stubbed `vscode` API.
- Tests create temporary git repos in the OS temp folder and clean up after themselves.
- README with run instructions and a guide for turning BugTrail into a VS Code plugin.