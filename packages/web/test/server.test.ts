import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initTrail, addRecord, buildTrailRecord } from '@bugtrail/core';
import { startServer } from '../src/server.js';

let dir: string;
let server: any;
let base: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bugtrail-web-'));
  await initTrail(dir);
  const rec = await buildTrailRecord(dir, { title: 'Web test bug', testName: 'web test', testFile: 'a.test.ts', status: 'open' });
  await addRecord(dir, rec);
  const started = await startServer({ root: dir, port: 0 });
  server = started.server;
  base = `http://127.0.0.1:${started.port}`;
});

afterAll(async () => {
  await new Promise(r => server.close(r));
  await rm(dir, { recursive: true, force: true });
});

describe('web server', () => {
  it('serves index.html', async () => {
    const res = await fetch(base + '/');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('BugTrail');
  });

  it('lists records via API', async () => {
    const res = await fetch(base + '/api/records');
    expect(res.status).toBe(200);
    const data = await res.json() as any;
    expect(data.records.length).toBe(1);
    expect(data.records[0].title).toBe('Web test bug');
  });

  it('filters by status', async () => {
    const res = await fetch(base + '/api/records?status=fixed');
    const data = await res.json() as any;
    expect(data.records.length).toBe(0);
  });

  it('returns a single record', async () => {
    const list = await (await fetch(base + '/api/records')).json() as any;
    const id = list.records[0].id;
    const res = await fetch(base + '/api/records/' + id);
    expect(res.status).toBe(200);
    const rec = await res.json() as any;
    expect(rec.id).toBe(id);
  });

  it('updates status via API', async () => {
    const list = await (await fetch(base + '/api/records')).json() as any;
    const id = list.records[0].id;
    const res = await fetch(base + '/api/records/' + id + '/status', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'reproducing' })
    });
    expect(res.status).toBe(200);
    const rec = await res.json() as any;
    expect(rec.status).toBe('reproducing');
  });

  it('404s unknown record', async () => {
    const res = await fetch(base + '/api/records/nope');
    expect(res.status).toBe(404);
  });
});
