# BugTrail

> A local-first bug trail that links a failing test, issue, commit and owner into one offline record and ends with the exact next command to run.

Task: BugTrail: local-first bug trail linking failing test, issue, commit and owner with one-click repro; better than issue trackers by ending in the next command #devtools #vscode #web _(idea from Jarvis)_

## Why it is better than what exists
- git-bug: adds failing-test/commit/owner linkage and a generated repro command instead of only a git-backed tracker
- driusan/bug: structured trail with machine-readable links, not just plaintext issue folders
- MantisBT: no server/database required; bugs live in the repo and branch with code
- bugsink: local-first and repo-native rather than SaaS-first error tracking
- checkra1n/bug tracker: one-click repro and VS Code/web surfaces instead of a generic issue list

## Features
- Local-first .bugtrail/ trail stored in the repo, offline-first, no vendor lock-in
- One-click repro: generates and runs the exact failing command (test, script, or CLI)
- Links failing test -> issue -> commit -> owner -> repro command
- VS Code extension with tree view, status bar, and command palette actions
- Local web UI for browsing trail, filtering by owner/status, and copying repro
- CLI for init/add/list/show/repro/sync
- Git-native: works offline, branches/merges with code, exports/imports to issue trackers
- Core logic separated from UI so CLI, VS Code and web share one engine

## Stack
TypeScript/Node.js core (@bugtrail/core), Vitest tests, CLI via Node/Commander, VS Code extension via VS Code API, local web UI via Node server + static HTML/CSS/JS

## Becoming a plugin
VS Code extension wraps @bugtrail/core; the same core powers the CLI and local web UI, so the plugin is a thin UI over a reusable local-first engine

## Steps
- [x] 1. Initialize npm/TypeScript workspace with Vitest and a failing smoke test
- [x] 2. Define BugTrail schema and validation for trail records
- [x] 3. Implement git adapter: repo root, current commit, blame/log lookup, status
- [x] 4. Implement test-runner adapter to capture failing test name, file, command and output
- [x] 5. Add CLI: bugtrail init, add, list, show, repro
- [x] 6. Generate one-click repro command and runner with pass/fail result
- [x] 7. Link issue, commit, owner and repro into a single trail record
- [x] 8. Build local web UI served by Node with list/detail/filter views
- [x] 9. Build VS Code extension: tree view, status bar, commands for add/show/repro
- [x] 10. Add sync/export/import for issue trackers and JSON backup
- [x] 11. Add integration tests for CLI, git adapter, web and extension core
- [x] 12. Write README with run instructions and how to turn BugTrail into a VS Code plugin
- [x] 13. Fix the dependency name in packages/integration/package.json (`@bugtrail/vscode-extension` → `bugtrail-vscode`) so `npm install` succeeds from a clean clone, and verify with a fresh install + build + test run.
- [ ] 14. Validate numeric CLI flags: reject non-integer `--timeout` (and similar) with a clear error and non-zero exit instead of silently passing NaN to the repro runner.
- [ ] 15. Make `npm test` green by moving the intentionally failing smoke test out of the default vitest include (or tagging it as an expected-fail/skip), so CI and first-run verification are trustworthy.
- [ ] 16. Prove the VS Code extension activates in a real VS Code host (add an activation smoke test or documented manual check), delete the committed `bugtrail-vscode-0.1.0.tgz` artifact, and make `bugtrail-web` fail with a clear message when run outside a git repo.
