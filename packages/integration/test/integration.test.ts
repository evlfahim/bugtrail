import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  initTrail, addRecord, loadTrail, buildTrailRecord, currentCommit, repoRoot,
  status as gitStatus, commitByHash, runRepro, syncAll, exportBackup, importBackup,
} from '@bugtrail/core';
import { buildProgram } from '../../cli/src/cli.js';
import { startServer } from '../../web/src/server.js';
import { TrailTreeProvider } from '../../vscode-extension/src/treeProvider.js';
import * as vscode from 'vscode';

const execFileAsync = promisify(execFile);

async function git(cwd: string, args: string[]) {
  await execFileAsync('git', args, { cwd });
}

async function makeRepo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'bugtrail-it-'));
  await git(dir, ['init', '-q']);
  await git(dir, ['config', 'user.email', 'it@example.com']);
  await git(dir, ['config', 'user.name', 'Integration Tester']);
  await writeFile(join(dir, 'a.js'), 'console.log(1)\n');
  await git(dir, ['add', '.']);
  await git(dir, ['commit', '-qm', 'initial commit']);
  return dir;
}

async function runCli(args: string[], cwd: string): Promise<string> {
  const logs: string[] = [];
  const orig = console.log;
  console.log = (...a: any[]) => { logs.push(a.join(' ')); };
  try {
    const program = buildProgram();
    program.exitOverride();
    await program.parseAsync(['node', 'bugtrail', ...args, '--cwd', cwd]);
  } finally { console.log = orig; }
  return logs.join('\n');
}

describe('integration: git adapter', () => {
  let dir: string;
  beforeEach(async () => { dir = await makeRepo(); });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it('resolves root, current commit and status', async () => {
    expect(await repoRoot(dir)).toBe(dir);
    const c = await currentCommit(dir);
    expect(c).not.toBeNull();
    expect(c!.message).toBe('initial commit');
    expect(c!.author).toBe('Integration Tester');
    const st = await gitStatus(dir);
    expect(st).not.toBeNull();
    expect(st!.clean).toBe(true);
    const byHash = await commitByHash(c!.hash, dir);
    expect(byHash?.hash).toBe(c!.hash);
  });
});

describe('integration: CLI end-to-end', () => {
  let dir: string;
  beforeEach(async () => { dir = await makeRepo(); });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it('init -> add -> list -> show -> repro -> export -> import', async () => {
    const initOut = await runCli(['init'], dir);
    expect(initOut).toMatch(/Initialized/);

    const addOut = await runCli(['add', '--title', 'integration bug', '--test-name', 'it test', '--command', 'node -e "process.exit(0)"', '--owner', 'it-owner'], dir);
    expect(addOut).toMatch(/Added /);

    const listOut = await runCli(['list'], dir);
    expect(listOut).toMatch(/integration bug/);
    expect(listOut).toMatch(/it-owner/);
    const id = listOut.split(/\s+/)[0];

    const showOut = await runCli(['show', id], dir);
    expect(showOut).toMatch(/integration bug/);
    expect(showOut).toMatch(/commit:/);

    const reproOut = await runCli(['repro', id], dir);
    expect(reproOut).toMatch(/Result: pass/);

    const trail = await loadTrail(dir);
    expect(trail.records[0].status).toBe('fixed');
    expect(trail.records[0].commit?.hash).toBeTruthy();

    const backup = await exportBackup(dir);
    const imported = await importBackup(dir, backup, 'merge');
    expect(imported.total).toBe(1);

    const sync = await syncAll(dir);
    expect(sync.backup).toContain('integration bug');
    expect(sync.trackerMarkdown).toContain('integration bug');
  });

  it('runs the real bugtrail bin end-to-end', async () => {
    const bin = new URL('../../cli/bin/bugtrail.js', import.meta.url).pathname;
    const run = async (args: string[]) => {
      const { stdout } = await execFileAsync('node', [bin, ...args, '--cwd', dir]);
      return stdout;
    };
    expect(await run(['init'])).toMatch(/Initialized/);
    const addOut = await run(['add', '--title', 'bin bug', '--command', 'node -e "process.exit(0)"', '--owner', 'bin-owner']);
    expect(addOut).toMatch(/Added /);
    const listOut = await run(['list']);
    expect(listOut).toMatch(/bin bug/);
    const id = listOut.split(/\s+/)[0];
    expect(await run(['show', id])).toMatch(/bin-owner/);
    expect(await run(['repro', id])).toMatch(/Result: pass/);
    const exportOut = await run(['export', '--format', 'tracker-json']);
    expect(exportOut).toContain('bin bug');
  }, 60000);
});

describe('integration: web server', () => {
  let dir: string;
  let server: any;
  let base: string;
  beforeEach(async () => {
    dir = await makeRepo();
    await initTrail(dir);
    const rec = await buildTrailRecord(dir, { title: 'web it bug', testName: 'web it', command: 'node -e "process.exit(0)"' });
    await addRecord(dir, rec);
    const started = await startServer({ root: dir, port: 0 });
    server = started.server;
    base = `http://127.0.0.1:${started.port}`;
  });
  afterEach(async () => {
    await new Promise(r => server.close(r));
    await rm(dir, { recursive: true, force: true });
  });

  it('serves UI and API and runs repro', async () => {
    const html = await (await fetch(base + '/')).text();
    expect(html).toContain('BugTrail');
    const list = await (await fetch(base + '/api/records')).json() as any;
    expect(list.records).toHaveLength(1);
    const id = list.records[0].id;
    const reproRes = await fetch(base + '/api/records/' + id + '/repro', { method: 'POST' });
    expect(reproRes.status).toBe(200);
    const repro = await reproRes.json() as any;
    expect(repro.result.passed).toBe(true);
  });
});

describe('integration: extension core', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await makeRepo();
    await initTrail(dir);
    const rec = await buildTrailRecord(dir, { title: 'ext it bug', testName: 'ext it', command: 'node -e "process.exit(0)"' });
    await addRecord(dir, rec);
    (vscode as any).workspace.workspaceFolders = [{ uri: { fsPath: dir } }];
  });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it('tree provider lists records and repro runs', async () => {
    const provider = new TrailTreeProvider();
    const items = await provider.getChildren();
    expect(items).toHaveLength(1);
    expect(items[0].record.title).toBe('ext it bug');
    const result = await runRepro(items[0].record, dir);
    expect(result.passed).toBe(true);
  });
});
