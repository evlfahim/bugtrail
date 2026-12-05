import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { buildTrailRecord, linkRecord } from '../src/link.js';
import { TrailRecord } from '../src/schema.js';

const exec = promisify(execFile);
let dir: string;

async function git(args: string[]) { await exec('git', args, { cwd: dir }); }

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bugtrail-link-'));
  await git(['init', '-q']);
  await git(['config', 'user.email', 't@example.com']);
  await git(['config', 'user.name', 'Tester']);
  await mkdir(join(dir, 'src'), { recursive: true });
  await writeFile(join(dir, 'src', 'a.test.ts'), 'export {};\n');
  await writeFile(join(dir, 'package.json'), JSON.stringify({ scripts: { test: 'vitest run' } }));
  await git(['add', '.']);
  await git(['commit', '-q', '-m', 'init']);
});

afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe('buildTrailRecord', () => {
  it('links commit, owner and repro automatically', async () => {
    const rec = await buildTrailRecord(dir, { title: 'bug', testName: 'fails', testFile: 'src/a.test.ts' });
    expect(rec.commit?.hash).toMatch(/^[0-9a-f]{40}$/);
    expect(rec.owner?.name).toBe('Tester');
    expect(rec.repro?.command).toBeTruthy();
    expect(rec.test.command).toBe(rec.repro?.command);
  });
  it('uses explicit issue/commit/owner and explicit command', async () => {
    const rec = await buildTrailRecord(dir, {
      title: 'bug', issueId: 'BUG-1', issueUrl: 'https://x/1',
      commitHash: 'HEAD', ownerName: 'Alice', ownerEmail: 'a@x', command: 'npm run x',
    });
    expect(rec.issue?.id).toBe('BUG-1');
    expect(rec.commit?.hash).toMatch(/^[0-9a-f]{40}$/);
    expect(rec.owner?.name).toBe('Alice');
    expect(rec.repro?.command).toBe('npm run x');
  });
});

describe('linkRecord', () => {
  it('fills missing refs on an existing record', async () => {
    const rec: TrailRecord = {
      id: 'x1', title: 't', status: 'open',
      test: { name: 'n' }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    const linked = await linkRecord(dir, rec);
    expect(linked.commit?.hash).toBeTruthy();
    expect(linked.owner?.name).toBe('Tester');
    expect(linked.repro?.command).toBeTruthy();
  });
});
