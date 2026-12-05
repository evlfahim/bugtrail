import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { buildProgram, parsePositiveIntFlag } from '../src/cli.js';

const execFileAsync = promisify(execFile);

async function git(cwd: string, args: string[]) {
  await execFileAsync('git', args, { cwd });
}

describe('bugtrail CLI', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'bugtrail-cli-'));
    await git(dir, ['init', '-q']);
    await git(dir, ['config', 'user.email', 't@t']);
    await git(dir, ['config', 'user.name', 't']);
    await import('node:fs/promises').then(m => m.writeFile(join(dir, 'a.js'), 'console.log(1)\n'));
    await git(dir, ['add', '.']);
    await git(dir, ['commit', '-qm', 'init']);
  });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  async function run(args: string[]): Promise<{ stdout: string; code: number }> {
    const logs: string[] = [];
    const orig = console.log;
    console.log = (...a: any[]) => { logs.push(a.join(' ')); };
    try {
      const program = buildProgram();
      program.exitOverride();
      await program.parseAsync(['node', 'bugtrail', ...args, '--cwd', dir]);
    } catch (e: any) {
      if (e?.code === 'commander.helpDisplayed' || e?.code === 'commander.version') { /* ok */ }
      else if (e?.code === 'commander.unknownCommand' || e?.code === 'commander.missingArgument') throw e;
      else throw e;
    } finally { console.log = orig; }
    return { stdout: logs.join('\n'), code: 0 };
  }

  it('init creates .bugtrail/trail.json', async () => {
    const { stdout } = await run(['init']);
    expect(stdout).toMatch(/Initialized/);
    const raw = JSON.parse(await readFile(join(dir, '.bugtrail', 'trail.json'), 'utf8'));
    expect(raw.version).toBe(1);
    expect(raw.records).toEqual([]);
  });

  it('add + list + show round-trip', async () => {
    await run(['add', '--title', 'demo bug', '--test-name', 'fails', '--command', 'node -e "process.exit(1)"', '--owner', 'alice']);
    const list = await run(['list']);
    expect(list.stdout).toMatch(/demo bug/);
    expect(list.stdout).toMatch(/alice/);
    const id = list.stdout.split(/\s+/)[0];
    const show = await run(['show', id]);
    expect(show.stdout).toMatch(/demo bug/);
    expect(show.stdout).toMatch(/alice/);
  });

  it('repro runs command and records result', async () => {
    await run(['add', '--title', 'repro bug', '--test-name', 't', '--command', 'node -e "process.exit(0)"']);
    const list = await run(['list']);
    const id = list.stdout.split(/\s+/)[0];
    const repro = await run(['repro', id]);
    expect(repro.stdout).toMatch(/Result: pass/);
    const raw = JSON.parse(await readFile(join(dir, '.bugtrail', 'trail.json'), 'utf8'));
    expect(raw.records[0].repro.lastResult).toBe('pass');
    expect(raw.records[0].status).toBe('fixed');
  });

  it('parsePositiveIntFlag accepts valid integers and rejects invalid ones', () => {
    expect(parsePositiveIntFlag('120000', '--timeout')).toBe(120000);
    expect(parsePositiveIntFlag('1', '--timeout')).toBe(1);
    expect(() => parsePositiveIntFlag('abc', '--timeout')).toThrow(/Invalid value for --timeout/);
    expect(() => parsePositiveIntFlag('1.5', '--timeout')).toThrow(/Invalid value for --timeout/);
    expect(() => parsePositiveIntFlag('-1', '--timeout')).toThrow(/Invalid value for --timeout/);
    expect(() => parsePositiveIntFlag('0', '--timeout')).toThrow(/Invalid value for --timeout/);
    expect(() => parsePositiveIntFlag('', '--timeout')).toThrow(/Invalid value for --timeout/);
    expect(() => parsePositiveIntFlag('1e6', '--timeout')).toThrow(/Invalid value for --timeout/);
  });

  it('repro rejects non-integer --timeout with a clear error', async () => {
    await run(['add', '--title', 'timeout bug', '--test-name', 't', '--command', 'node -e "process.exit(0)"']);
    const list = await run(['list']);
    const id = list.stdout.split(/\s+/)[0];
    await expect(run(['repro', id, '--timeout', 'abc'])).rejects.toThrow(/Invalid value for --timeout/);
    await expect(run(['repro', id, '--timeout', '1.5'])).rejects.toThrow(/Invalid value for --timeout/);
    // record must not have been updated with a bogus run
    const raw = JSON.parse(await readFile(join(dir, '.bugtrail', 'trail.json'), 'utf8'));
    expect(raw.records[0].repro?.lastResult).toBeUndefined();
  });
});
