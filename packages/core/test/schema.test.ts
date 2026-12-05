import { describe, it, expect } from 'vitest';
import { validateTrail, validateRecord, emptyTrail, isTrailStatus } from '../src/index.js';

const validRecord = {
  id: 'bug-001',
  title: 'Failing login test',
  status: 'open',
  test: { name: 'login works', file: 'tests/login.test.ts', command: 'npm test' },
  issue: { id: 'ISSUE-42', url: 'https://example.com/42' },
  commit: { hash: 'a1b2c3d4e5f6', message: 'fix' },
  owner: { name: 'Ada', email: 'ada@example.com' },
  repro: { command: 'npm test -- login', lastResult: 'fail' },
  tags: ['auth'],
  createdAt: '2026-12-05T00:00:00.000Z',
  updatedAt: '2026-12-05T00:00:00.000Z'
};

describe('schema validation', () => {
  it('accepts a valid trail', () => {
    const trail = { version: 1, records: [validRecord] };
    expect(validateTrail(trail).valid).toBe(true);
  });

  it('rejects empty trail file', () => {
    expect(validateTrail(emptyTrail()).valid).toBe(true);
    expect(validateTrail({}).valid).toBe(false);
  });

  it('rejects bad status', () => {
    const r = { ...validRecord, status: 'bogus' };
    expect(validateRecord(r).errors.join(' ')).toMatch(/status/);
  });

  it('rejects missing test name', () => {
    const r = { ...validRecord, test: { name: '' } };
    expect(validateRecord(r).valid).toBe(false);
  });

  it('rejects bad commit hash', () => {
    const r = { ...validRecord, commit: { hash: 'xyz' } };
    expect(validateRecord(r).valid).toBe(false);
  });

  it('rejects duplicate ids', () => {
    const trail = { version: 1, records: [validRecord, { ...validRecord }] };
    expect(validateTrail(trail).errors.join(' ')).toMatch(/duplicate/);
  });

  it('rejects bad dates', () => {
    const r = { ...validRecord, createdAt: 'not-a-date' };
    expect(validateRecord(r).valid).toBe(false);
  });

  it('isTrailStatus narrows', () => {
    expect(isTrailStatus('open')).toBe(true);
    expect(isTrailStatus('nope')).toBe(false);
  });
});
