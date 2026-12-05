# BugTrail

Local-first bug trail linking a failing test, issue, commit and owner into one offline record, ending with the exact next command to run.

## Packages
- `@bugtrail/core` — schema, validation, git adapter, test-runner adapter, storage, repro, link engine
- `@bugtrail/cli` — `bugtrail init|add|link|list|show|repro|export|import|sync`
- `@bugtrail/web` — local web UI + JSON API (`bugtrail-web`)
- `bugtrail-vscode` — VS Code extension (tree view, status bar, commands)
- `@bugtrail/integration` — cross-package integration tests (CLI bin, git adapter, web server, extension core)

## Run
```
npm install
npm run build
npm test
# integration tests only (CLI bin, git adapter, web, extension core):
npx vitest run packages/integration
npm run bugtrail -- init
npm run bugtrail -- add --title "Bug" --test-name "my test"
npm run bugtrail -- list
npm run bugtrail -- repro <id>
npm run bugtrail -- export --format backup --out backup.json
npm run bugtrail -- export --format tracker-md
npm run bugtrail -- import backup.json --mode merge
npm run bugtrail -- sync --out-dir out
npm run web
```

## VS Code extension
Open the repo in VS Code, run `npm install && npm run build`, then press F5 (Extension Development Host) or install the `packages/vscode-extension` folder as an extension. Commands: `BugTrail: Add Bug`, `BugTrail: Show Bug`, `BugTrail: Run Repro`, `BugTrail: Refresh`. Tree view in the Explorer sidebar; status bar shows open bug count.
