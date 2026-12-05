import { Command } from 'commander';
import { randomUUID } from 'node:crypto';
import {
  initTrail, loadTrail, addRecord, findRecord, updateRecord,
  currentCommit, repoRoot, runTestCommand, parseTestOutput,
  TrailRecord, TrailStatus, TRAIL_STATUSES, isTrailStatus,
} from '@bugtrail/core';

function shortId(): string {
  return randomUUID().slice(0, 8);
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
      const now = new Date().toISOString();
      const testName = opts.testName ?? 'unknown test';
      const command = opts.command ?? 'npm test';
      let commit: import('@bugtrail/core').CommitRef | undefined = opts.commit ? { hash: opts.commit } : undefined;
      if (!commit) {
        const head = await currentCommit(root);
        if (head) commit = { hash: head.hash, message: head.message, author: head.author, date: head.date };
      } else {
        const head = await currentCommit(root);
        if (head && head.hash.startsWith(commit.hash)) commit = { hash: head.hash, message: head.message, author: head.author, date: head.date };
      }
      const rec: TrailRecord = {
        id: shortId(),
        title: opts.title,
        status: opts.status as TrailStatus,
        test: { name: testName, file: opts.testFile, command },
        issue: opts.issue ? { id: opts.issue, url: opts.issueUrl } : undefined,
        commit,
        owner: opts.owner ? { name: opts.owner, email: opts.ownerEmail } : undefined,
        repro: { command },
        tags: opts.tag.length ? opts.tag : undefined,
        createdAt: now,
        updatedAt: now,
      };
      await initTrail(root);
      await addRecord(root, rec);
      console.log(`Added ${rec.id}: ${rec.title}`);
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
      const command = rec.repro?.command ?? rec.test.command;
      if (!command) throw new Error('Record has no repro command');
      console.log(`Running: ${command}`);
      const failure = await runTestCommand(command, root, Number(opts.timeout));
      const result = failure.passed ? 'pass' : 'fail';
      await updateRecord(root, rec.id, {
        repro: { command, lastRunAt: new Date().toISOString(), lastResult: result, lastOutput: failure.output.slice(0, 4000) },
        status: result === 'pass' ? 'fixed' : rec.status,
      });
      console.log(`Result: ${result} (exit ${failure.exitCode})`);
      if (failure.output) console.log('--- output ---');
      if (failure.output) console.log(failure.output.slice(0, 2000));
      if (result === 'fail') process.exitCode = 1;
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
