import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repoRoot, isGitRepo, currentCommit, log, blame, status } from '../src/index.js';

let dir: string;

function git(args: string[]) {
  execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'bugtrail-git-'));
  git(['init', '-q']);
  git(['config', 'user.email', 'test@example.com']);
  git(['config', 'user.name', 'Test User']);
  git(['config', 'commit.gpgsign', 'false']);
  writeFileSync(join(dir, 'a.txt'), 'line1\nline2\nline3\n');
  git(['add', 'a.txt']);
  git(['commit', '-q', '-m', 'initial commit']);
  writeFileSync(join(dir, 'b.txt'), 'hello\n');
  git(['add', 'b.txt']);
  git(['commit', '-q', '-m', 'second commit']);
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('git adapter', () => {
  it('finds repo root', async () => {
    expect(await repoRoot(dir)).toBe(dir);
    expect(await isGitRepo(dir)).toBe(true);
  });

  it('returns null outside a repo', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'bugtrail-norepo-'));
    expect(await repoRoot(tmp)).toBeNull();
    rmSync(tmp, { recursive: true, force: true });
  });

  it('reads current commit', async () => {
    const c = await currentCommit(dir);
    expect(c).not.toBeNull();
    expect(c!.message).toBe('second commit');
    expect(c!.author).toBe('Test User');
    expect(c!.hash).toMatch(/^[0-9a-f]{40}$/);
  });

  it('reads log', async () => {
    const commits = await log(dir, 5);
    expect(commits.length).toBe(2);
    expect(commits[0].message).toBe('second commit');
    expect(commits[1].message).toBe('initial commit');
  });

  it('blames a line', async () => {
    const b = await blame('a.txt', 2, dir);
    expect(b).not.toBeNull();
    expect(b!.content).toBe('line2');
    expect(b!.author).toBe('Test User');
    expect(b!.hash).toMatch(/^[0-9a-f]{40}$/);
  });

  it('reports status', async () => {
    const clean = await status(dir);
    expect(clean!.clean).toBe(true);
    writeFileSync(join(dir, 'c.txt'), 'new\n');
    const dirty = await status(dir);
    expect(dirty!.untracked).toContain('c.txt');
    expect(dirty!.clean).toBe(false);
  });
});
