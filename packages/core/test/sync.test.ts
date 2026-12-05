import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initTrail, addRecord } from '../src/storage.js';
import { exportBackup, importBackup, exportTrackerMarkdown, exportTrackerJson, recordToIssue, syncAll } from '../src/sync.js';
import { TrailRecord } from '../src/schema.js';

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'bugtrail-sync-')); await initTrail(dir); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

function rec(id: string, title = 'Bug'): TrailRecord {
  const now = new Date().toISOString();
  return { id, title, status: 'open', test: { name: 't' }, createdAt: now, updatedAt: now };
}

describe('sync', () => {
  it('exports and imports backup', async () => {
    await addRecord(dir, rec('a1', 'Alpha'));
    const backup = await exportBackup(dir);
    const parsed = JSON.parse(backup);
    expect(parsed.records).toHaveLength(1);
    const res = await importBackup(dir, backup, 'merge');
    expect(res.added).toBe(0);
    expect(res.skipped).toBe(1);
  });

  it('imports new records in merge mode', async () => {
    await addRecord(dir, rec('a1'));
    const backup = JSON.stringify({ version: 1, records: [rec('a1'), rec('b2', 'Beta')] });
    const res = await importBackup(dir, backup, 'merge');
    expect(res.added).toBe(1);
    expect(res.total).toBe(2);
  });

  it('replace mode overwrites', async () => {
    await addRecord(dir, rec('a1'));
    await addRecord(dir, rec('b2'));
    const backup = JSON.stringify({ version: 1, records: [rec('c3')] });
    const res = await importBackup(dir, backup, 'replace');
    expect(res.total).toBe(1);
  });

  it('recordToIssue maps fields', () => {
    const r = rec('x1', 'My bug');
    r.commit = { hash: 'abcdef123456', message: 'fix' };
    r.owner = { name: 'Alice', email: 'a@x' };
    r.repro = { command: 'npm test', lastResult: 'fail', lastRunAt: '2026-01-01' };
    const issue = recordToIssue(r);
    expect(issue.title).toBe('My bug');
    expect(issue.state).toBe('open');
    expect(issue.labels).toContain('bugtrail');
    expect(issue.body).toContain('abcdef1');
    expect(issue.body).toContain('Alice');
  });

  it('exports tracker markdown and json', async () => {
    await addRecord(dir, rec('a1', 'Alpha'));
    const md = await exportTrackerMarkdown(dir);
    expect(md).toContain('Alpha');
    const json = JSON.parse(await exportTrackerJson(dir));
    expect(json).toHaveLength(1);
    const all = await syncAll(dir);
    expect(all.backup).toContain('a1');
    expect(all.trackerMarkdown).toContain('Alpha');
  });
});
