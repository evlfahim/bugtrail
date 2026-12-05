import { TRAIL_STATUSES, TrailFile, TrailRecord, TrailStatus } from './schema.js';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isIsoDate(s: unknown): boolean {
  if (typeof s !== 'string') return false;
  const t = Date.parse(s);
  return !Number.isNaN(t);
}

function validateTest(v: unknown, errors: string[]): void {
  if (!isRecord(v)) { errors.push('test: must be an object'); return; }
  if (typeof v.name !== 'string' || v.name.trim() === '') errors.push('test.name: required non-empty string');
  if (v.file !== undefined && typeof v.file !== 'string') errors.push('test.file: must be a string');
  if (v.command !== undefined && typeof v.command !== 'string') errors.push('test.command: must be a string');
}

export function validateRecord(v: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(v)) return { valid: false, errors: ['record: must be an object'] };
  const r = v as Partial<TrailRecord>;

  if (typeof r.id !== 'string' || r.id.trim() === '') errors.push('id: required non-empty string');
  if (typeof r.title !== 'string' || r.title.trim() === '') errors.push('title: required non-empty string');
  if (typeof r.status !== 'string' || !(TRAIL_STATUSES as readonly string[]).includes(r.status))
    errors.push(`status: must be one of ${TRAIL_STATUSES.join(', ')}`);

  validateTest(r.test, errors);

  if (r.issue !== undefined) {
    if (!isRecord(r.issue)) errors.push('issue: must be an object');
    else if (typeof r.issue.id !== 'string' || r.issue.id.trim() === '') errors.push('issue.id: required non-empty string');
  }
  if (r.commit !== undefined) {
    if (!isRecord(r.commit)) errors.push('commit: must be an object');
    else if (typeof r.commit.hash !== 'string' || !/^[0-9a-f]{7,40}$/i.test(r.commit.hash))
      errors.push('commit.hash: must be a git hash (7-40 hex chars)');
  }
  if (r.owner !== undefined) {
    if (!isRecord(r.owner)) errors.push('owner: must be an object');
    else if (typeof r.owner.name !== 'string' || r.owner.name.trim() === '') errors.push('owner.name: required non-empty string');
  }
  if (r.repro !== undefined) {
    if (!isRecord(r.repro)) errors.push('repro: must be an object');
    else if (typeof r.repro.command !== 'string' || r.repro.command.trim() === '') errors.push('repro.command: required non-empty string');
    else if (r.repro.lastResult !== undefined && r.repro.lastResult !== 'pass' && r.repro.lastResult !== 'fail')
      errors.push('repro.lastResult: must be "pass" or "fail"');
  }
  if (r.tags !== undefined && (!Array.isArray(r.tags) || r.tags.some(t => typeof t !== 'string')))
    errors.push('tags: must be an array of strings');
  if (!isIsoDate(r.createdAt)) errors.push('createdAt: required ISO date string');
  if (!isIsoDate(r.updatedAt)) errors.push('updatedAt: required ISO date string');

  return { valid: errors.length === 0, errors };
}

export function validateTrail(v: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(v)) return { valid: false, errors: ['trail: must be an object'] };
  const t = v as Partial<TrailFile>;
  if (t.version !== 1) errors.push('version: must be 1');
  if (!Array.isArray(t.records)) {
    errors.push('records: must be an array');
    return { valid: false, errors };
  }
  const seen = new Set<string>();
  t.records.forEach((rec, i) => {
    const res = validateRecord(rec);
    res.errors.forEach(e => errors.push(`records[${i}].${e}`));
    if (isRecord(rec) && typeof rec.id === 'string') {
      if (seen.has(rec.id)) errors.push(`records[${i}].id: duplicate id "${rec.id}"`);
      seen.add(rec.id);
    }
  });
  return { valid: errors.length === 0, errors };
}

export function assertValidTrail(v: unknown): asserts v is TrailFile {
  const res = validateTrail(v);
  if (!res.valid) throw new Error(`Invalid trail:\n${res.errors.join('\n')}`);
}

export function isTrailStatus(s: string): s is TrailStatus {
  return (TRAIL_STATUSES as readonly string[]).includes(s);
}
