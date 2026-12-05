import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * bugtrail-web must fail with a clear message (and non-zero exit) when run
 * outside a git repo, instead of silently serving a folder with no trail.
 */
describe('bugtrail-web outside a git repo', () => {
  let dir: string;
  const bin = new URL('../bin/bugtrail-web.js', import.meta.url).pathname;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'bugtrail-web-nogit-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('exits 1 with a clear error when cwd is not a git repo', async () => {
    let stderr = '';
    let code: number | null = 0;
    try {
      await execFileAsync('node', [bin, '--cwd', dir], { cwd: dir });
    } catch (err: any) {
      code = err.code;
      stderr = err.stderr ?? '';
    }
    expect(code).toBe(1);
    expect(stderr).toContain('not inside a git repository');
    expect(stderr).toContain('git init');
    expect(stderr).toContain('--cwd');
  }, 60000);

  it('starts normally inside a git repo', async () => {
    await execFileAsync('git', ['init', '-q'], { cwd: dir });
    await writeFile(join(dir, 'a.txt'), 'x\n');
    const { spawn } = await import('node:child_process');
    const child = spawn('node', [bin, '--cwd', dir, '--port', '0'], { cwd: dir, detached: true });
    const exited = new Promise<number>(resolve => child.on('exit', code => resolve(code ?? 0)));
    let stdout = '';
    child.stdout.on('data', d => { stdout += d; });
    // wait until the server announces itself (or the child dies early)
    const announced = await new Promise<boolean>(resolve => {
      const timer = setTimeout(() => resolve(false), 15000);
      child.stdout.on('data', () => {
        if (stdout.includes('BugTrail web UI')) { clearTimeout(timer); resolve(true); }
      });
      child.on('exit', () => { clearTimeout(timer); resolve(false); });
    });
    try { process.kill(-child.pid!, 'SIGINT'); } catch { /* already gone */ }
    await exited;
    expect(announced).toBe(true);
    expect(stdout).toContain('BugTrail web UI');
  }, 30000);
});