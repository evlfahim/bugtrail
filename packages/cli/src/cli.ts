import { Command } from 'commander';
import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import {
  initTrail, loadTrail, addRecord, findRecord, updateRecord,
  currentCommit, repoRoot, runTestCommand, parseTestOutput, runRepro, generateReproCommand, detectReproCommand,
  buildTrailRecord, linkRecord,
  exportBackup, importBackup, exportTrackerMarkdown, exportTrackerJson, syncAll,
  TrailRecord, TrailStatus, TRAIL_STATUSES, isTrailStatus,
} from '@bugtrail/core';

function shortId(): string {
  return randomUUID().slice(0, 8);
}

/** Parse a positive-integer CLI flag value; throws a clear error otherwise. */
export function parsePositiveIntFlag(value: string, flagName: string): number {
  const trimmed = String(value).trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid value for ${flagName}: "${value}" (expected a positive integer, e.g. 120000)`);
  }
  const n = Number(trimmed);
  if (!Number.isSafeInteger(n) || n <= 0) {
    throw new Error(`Invalid value for ${flagName}: "${value}" (expected a positive integer, e.g. 120000)`);
  }
  return n;
}

async function resolveRoot(cwd: string): Promise<string> {
  const root = await repoRoot(cwd);
  return root ?? cwd;
}

export function buildProgram(): Command {
  const program = new Command();
  program.name('bugtrail').description('Local-first bug trail').version('0.1.0');

  program.command('init')
    .description('Initialize .bugtrail/ in the repo')
    .option('--cwd <path>', 'working directory', process.cwd())
    .action(async (opts) => {
      const root = await resolveRoot(opts.cwd);
      const trail = await initTrail(root);
      console.log(`Initialized bugtrail at ${root}/.bugtrail (${trail.records.length} record(s))`);
    });

  program.command('add')
    .description('Add a trail record')
    .requiredOption('--title <title>', 'bug title')
    .option('--test-name <name>', 'failing test name')
    .option('--test-file <file>', 'failing test file')
    .option('--command <cmd>', 'test command')
    .option('--issue <id>', 'issue id')
    .option('--issue-url <url>', 'issue url')
    .option('--commit <hash>', 'commit hash (defaults to current HEAD)')
    .option('--owner <name>', 'owner name')
    .option('--owner-email <email>', 'owner email')
    .option('--tag <tag>', 'tag (repeatable)', (v, acc: string[]) => acc.concat([v]), [])
    .option('--status <status>', `status (${TRAIL_STATUSES.join('|')})`, 'open')
    .option('--cwd <path>', 'working directory', process.cwd())
    .action(async (opts) => {
      const cwd = opts.cwd;
      const root = await resolveRoot(cwd);
      if (!isTrailStatus(opts.status)) throw new Error(`Invalid status "${opts.status}"`);
      const rec = await buildTrailRecord(root, {
        title: opts.title,
        testName: opts.testName,
        testFile: opts.testFile,
        command: opts.command,
        issueId: opts.issue,
        issueUrl: opts.issueUrl,
        commitHash: opts.commit,
        ownerName: opts.owner,
        ownerEmail: opts.ownerEmail,
        tags: opts.tag,
        status: opts.status as TrailStatus,
      });
      await initTrail(root);
      await addRecord(root, rec);
      console.log(`Added ${rec.id}: ${rec.title}`);
    });

  program.command('link')
    .description('Fill missing issue/commit/owner/repro refs on a record')
    .argument('<id>', 'record id (prefix allowed)')
    .option('--cwd <path>', 'working directory', process.cwd())
    .action(async (id, opts) => {
      const root = await resolveRoot(opts.cwd);
      const rec = await findRecord(root, id);
      if (!rec) throw new Error(`Record "${id}" not found`);
      const linked = await linkRecord(root, rec);
      await updateRecord(root, rec.id, linked);
      console.log(`Linked ${linked.id}: commit=${linked.commit?.hash?.slice(0,7) ?? '-'} owner=${linked.owner?.name ?? '-'} repro=${linked.repro?.command ?? '-'}`);
    });

  program.command('list')
    .description('List trail records')
    .option('--status <status>', 'filter by status')
    .option('--owner <name>', 'filter by owner')
    .option('--cwd <path>', 'working directory', process.cwd())
    .action(async (opts) => {
      const root = await resolveRoot(opts.cwd);
      let trail = await loadTrail(root);
      if (opts.status) trail = { ...trail, records: trail.records.filter(r => r.status === opts.status) };
      if (opts.owner) trail = { ...trail, records: trail.records.filter(r => r.owner?.name === opts.owner) };
      if (trail.records.length === 0) { console.log('(no records)'); return; }
      for (const r of trail.records) {
        const owner = r.owner?.name ?? '-';
        console.log(`${r.id}  [${r.status}]  ${r.title}  (test: ${r.test.name}, owner: ${owner})`);
      }
    });

  program.command('show')
    .description('Show a trail record')
    .argument('<id>', 'record id (prefix allowed)')
    .option('--cwd <path>', 'working directory', process.cwd())
    .action(async (id, opts) => {
      const root = await resolveRoot(opts.cwd);
      const rec = await findRecord(root, id);
      if (!rec) throw new Error(`Record "${id}" not found`);
      console.log(`id:      ${rec.id}`);
      console.log(`title:   ${rec.title}`);
      console.log(`status:  ${rec.status}`);
      console.log(`test:    ${rec.test.name}${rec.test.file ? ` (${rec.test.file})` : ''}`);
      console.log(`command: ${rec.test.command ?? rec.repro?.command ?? '-'}`);
      if (rec.issue) console.log(`issue:   ${rec.issue.id}${rec.issue.url ? ` ${rec.issue.url}` : ''}`);
      if (rec.commit) console.log(`commit:  ${rec.commit.hash}${rec.commit.message ? ` ${rec.commit.message}` : ''}`);
      if (rec.owner) console.log(`owner:   ${rec.owner.name}${rec.owner.email ? ` <${rec.owner.email}>` : ''}`);
      if (rec.repro) {
        console.log(`repro:   ${rec.repro.command}`);
        if (rec.repro.lastResult) console.log(`result:  ${rec.repro.lastResult} (${rec.repro.lastRunAt})`);
      }
      if (rec.tags?.length) console.log(`tags:    ${rec.tags.join(', ')}`);
      console.log(`created: ${rec.createdAt}`);
      console.log(`updated: ${rec.updatedAt}`);
    });

  program.command('repro')
    .description('Run the repro command for a record')
    .argument('<id>', 'record id (prefix allowed)')
    .option('--cwd <path>', 'working directory', process.cwd())
    .option('--timeout <ms>', 'timeout in ms', '120000')
    .action(async (id, opts) => {
      const root = await resolveRoot(opts.cwd);
      const rec = await findRecord(root, id);
      if (!rec) throw new Error(`Record "${id}" not found`);
      const timeoutMs = parsePositiveIntFlag(opts.timeout, '--timeout');
      const command = await detectReproCommand(root, rec);
      console.log(`Running: ${command}`);
      const res = await runRepro({ ...rec, repro: { command } }, root, timeoutMs);
      const result = res.passed ? 'pass' : 'fail';
      await updateRecord(root, rec.id, {
        repro: { command, lastRunAt: res.ranAt, lastResult: result, lastOutput: res.output.slice(0, 4000) },
        status: result === 'pass' ? 'fixed' : rec.status,
      });
      console.log(`Result: ${result} (exit ${res.exitCode}, ${res.durationMs}ms)`);
      if (res.output) console.log('--- output ---');
      if (res.output) console.log(res.output.slice(0, 2000));
      if (result === 'fail') process.exitCode = 1;
    });


  program.command('export')
    .description('Export trail (JSON backup or tracker markdown/json)')
    .option('--format <fmt>', 'backup|tracker-md|tracker-json', 'backup')
    .option('--out <file>', 'write to file instead of stdout')
    .option('--cwd <path>', 'working directory', process.cwd())
    .action(async (opts) => {
      const root = await resolveRoot(opts.cwd);
      let payload: string;
      if (opts.format === 'backup') payload = await exportBackup(root);
      else if (opts.format === 'tracker-md') payload = await exportTrackerMarkdown(root);
      else if (opts.format === 'tracker-json') payload = await exportTrackerJson(root);
      else throw new Error(`Unknown format "${opts.format}"`);
      if (opts.out) { await writeFile(opts.out, payload, 'utf8'); console.log(`Exported ${opts.format} to ${opts.out}`); }
      else process.stdout.write(payload);
    });

  program.command('import')
    .description('Import a JSON backup')
    .argument('<file>', 'backup file')
    .option('--mode <mode>', 'merge|replace', 'merge')
    .option('--cwd <path>', 'working directory', process.cwd())
    .action(async (file, opts) => {
      const root = await resolveRoot(opts.cwd);
      const json = await readFile(file, 'utf8');
      const res = await importBackup(root, json, opts.mode);
      console.log(`Imported ${res.added} record(s) (${res.skipped} skipped, ${res.total} total)`);
    });

  program.command('sync')
    .description('Export JSON backup + tracker payloads')
    .option('--out-dir <dir>', 'write files to dir instead of stdout')
    .option('--cwd <path>', 'working directory', process.cwd())
    .action(async (opts) => {
      const root = await resolveRoot(opts.cwd);
      const { backup, trackerMarkdown, trackerJson } = await syncAll(root);
      if (opts.outDir) {
        const { mkdir } = await import('node:fs/promises');
        await mkdir(opts.outDir, { recursive: true });
        await writeFile(`${opts.outDir}/backup.json`, backup, 'utf8');
        await writeFile(`${opts.outDir}/tracker.md`, trackerMarkdown, 'utf8');
        await writeFile(`${opts.outDir}/tracker.json`, trackerJson, 'utf8');
        console.log(`Synced to ${opts.outDir} (backup.json, tracker.md, tracker.json)`);
      } else {
        console.log('--- backup.json ---'); console.log(backup);
        console.log('--- tracker.md ---'); console.log(trackerMarkdown);
      }
    });

  return program;
}

export async function run(argv: string[]): Promise<void> {
  await buildProgram().parseAsync(argv);
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  run(process.argv).catch(err => {
    console.error('bugtrail:', err?.message ?? err);
    process.exit(1);
  });
}
