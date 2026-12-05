import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTrail, findRecord, updateRecord, runRepro, detectReproCommand, repoRoot } from '@bugtrail/core';

const here = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(here, '..', 'public');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

export interface WebServerOptions {
  root: string;
  port?: number;
  host?: string;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body, null, 2);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(data);
}

function sendText(res: ServerResponse, status: number, body: string, type = 'text/plain; charset=utf-8'): void {
  res.writeHead(status, { 'Content-Type': type });
  res.end(body);
}

async function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string): Promise<void> {
  let rel = pathname === '/' ? '/index.html' : pathname;
  const safe = normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const filePath = join(PUBLIC_DIR, safe);
  if (!filePath.startsWith(PUBLIC_DIR)) { sendText(res, 403, 'Forbidden'); return; }
  try {
    const data = await readFile(filePath);
    const type = MIME[extname(filePath)] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    sendText(res, 404, 'Not found');
  }
}

export function createBugTrailServer(opts: WebServerOptions) {
  const root = opts.root;
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const pathname = url.pathname;

      if (pathname.startsWith('/api/')) {
        if (pathname === '/api/records' && req.method === 'GET') {
          const trail = await loadTrail(root);
          const status = url.searchParams.get('status');
          const owner = url.searchParams.get('owner');
          const q = url.searchParams.get('q')?.toLowerCase();
          let records = trail.records;
          if (status) records = records.filter(r => r.status === status);
          if (owner) records = records.filter(r => r.owner?.name === owner);
          if (q) records = records.filter(r =>
            r.title.toLowerCase().includes(q) ||
            r.test.name.toLowerCase().includes(q) ||
            (r.issue?.id ?? '').toLowerCase().includes(q) ||
            (r.tags ?? []).some(t => t.toLowerCase().includes(q)));
          const owners = [...new Set(trail.records.map(r => r.owner?.name).filter(Boolean))] as string[];
          const statuses = [...new Set(trail.records.map(r => r.status))];
          return sendJson(res, 200, { records, owners, statuses, total: trail.records.length });
        }
        const recMatch = pathname.match(/^\/api\/records\/([^/]+)$/);
        if (recMatch && req.method === 'GET') {
          const rec = await findRecord(root, recMatch[1]);
          if (!rec) return sendJson(res, 404, { error: 'Record not found' });
          return sendJson(res, 200, rec);
        }
        const reproMatch = pathname.match(/^\/api\/records\/([^/]+)\/repro$/);
        if (reproMatch && req.method === 'POST') {
          const rec = await findRecord(root, reproMatch[1]);
          if (!rec) return sendJson(res, 404, { error: 'Record not found' });
          const command = await detectReproCommand(root, rec);
          const result = await runRepro({ ...rec, repro: { command } }, root);
          const updated = await updateRecord(root, rec.id, {
            repro: { command, lastRunAt: result.ranAt, lastResult: result.passed ? 'pass' : 'fail', lastOutput: result.output.slice(0, 4000) },
            status: result.passed ? 'fixed' : rec.status,
          });
          return sendJson(res, 200, { result, record: updated });
        }
        const statusMatch = pathname.match(/^\/api\/records\/([^/]+)\/status$/);
        if (statusMatch && req.method === 'POST') {
          const rec = await findRecord(root, statusMatch[1]);
          if (!rec) return sendJson(res, 404, { error: 'Record not found' });
          const body = await readBody(req);
          const parsed = JSON.parse(body || '{}');
          const updated = await updateRecord(root, rec.id, { status: parsed.status });
          return sendJson(res, 200, updated);
        }
        return sendJson(res, 404, { error: 'Not found' });
      }

      return serveStatic(req, res, pathname);
    } catch (err: any) {
      return sendJson(res, 500, { error: err?.message ?? String(err) });
    }
  });
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 1_000_000) reject(new Error('body too large')); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

export async function startServer(opts: WebServerOptions): Promise<{ server: ReturnType<typeof createBugTrailServer>; port: number }> {
  const server = createBugTrailServer(opts);
  const port = opts.port ?? 0;
  await new Promise<void>((resolve) => server.listen(port, opts.host ?? '127.0.0.1', resolve));
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  return { server, port: actualPort };
}
