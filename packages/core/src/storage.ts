import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { emptyTrail, TrailFile, TrailRecord } from './schema.js';
import { validateTrail } from './validate.js';

export const TRAIL_DIR = '.bugtrail';
export const TRAIL_FILE = 'trail.json';

export function trailPath(root: string): string {
  return join(root, TRAIL_DIR, TRAIL_FILE);
}

export async function loadTrail(root: string): Promise<TrailFile> {
  try {
    const raw = await readFile(trailPath(root), 'utf8');
    const parsed = JSON.parse(raw);
    const res = validateTrail(parsed);
    if (!res.valid) throw new Error(`Invalid trail file:\n${res.errors.join('\n')}`);
    return parsed as TrailFile;
  } catch (err: any) {
    if (err?.code === 'ENOENT') return emptyTrail();
    throw err;
  }
}

export async function saveTrail(root: string, trail: TrailFile): Promise<void> {
  const res = validateTrail(trail);
  if (!res.valid) throw new Error(`Invalid trail:\n${res.errors.join('\n')}`);
  await mkdir(join(root, TRAIL_DIR), { recursive: true });
  await writeFile(trailPath(root), JSON.stringify(trail, null, 2) + '\n', 'utf8');
}

export async function initTrail(root: string): Promise<TrailFile> {
  const existing = await loadTrail(root);
  if (existing.records.length > 0 || (await fileExists(trailPath(root)))) return existing;
  const t = emptyTrail();
  await saveTrail(root, t);
  return t;
}

async function fileExists(p: string): Promise<boolean> {
  try { await readFile(p); return true; } catch { return false; }
}

export async function addRecord(root: string, rec: TrailRecord): Promise<TrailFile> {
  const trail = await loadTrail(root);
  if (trail.records.some(r => r.id === rec.id)) throw new Error(`Record id "${rec.id}" already exists`);
  trail.records.push(rec);
  await saveTrail(root, trail);
  return trail;
}

export async function findRecord(root: string, id: string): Promise<TrailRecord | null> {
  const trail = await loadTrail(root);
  return trail.records.find(r => r.id === id || r.id.startsWith(id)) ?? null;
}

export async function updateRecord(root: string, id: string, patch: Partial<TrailRecord>): Promise<TrailRecord> {
  const trail = await loadTrail(root);
  const rec = trail.records.find(r => r.id === id || r.id.startsWith(id));
  if (!rec) throw new Error(`Record "${id}" not found`);
  Object.assign(rec, patch, { id: rec.id, updatedAt: new Date().toISOString() });
  await saveTrail(root, trail);
  return rec;
}
