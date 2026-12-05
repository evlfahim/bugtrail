import { describe, it, expect } from 'vitest';
import { generateReproCommand, runRepro, detectReproCommand } from '../src/repro.js';
import { TrailRecord } from '../src/schema.js';

const base: TrailRecord = {
  id: 'abc12345', title: 't', status: 'open',
  test: { name: 'x', file: 'src/foo.test.ts', command: 'npm test' },
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
};

describe('generateReproCommand', () => {
  it('prefers repro.command', () => {
    expect(generateReproCommand({ ...base, repro: { command: 'npm run x' } })).toBe('npm run x');
  });
  it('falls back to test.command', () => {
    expect(generateReproCommand(base)).toBe('npm test');
  });
  it('falls back to vitest file command', () => {
    expect(generateReproCommand({ ...base, test: { name: 'x', file: 'src/foo.test.ts' } })).toBe('npx vitest run src/foo.test.ts');
  });
});

describe('runRepro', () => {
  it('returns pass result', async () => {
    const r = await runRepro({ ...base, repro: { command: 'node -e "process.exit(0)"' } });
    expect(r.passed).toBe(true);
    expect(r.exitCode).toBe(0);
    expect(r.durationMs).toBeGreaterThanOrEqual(0);
  });
  it('returns fail result', async () => {
    const r = await runRepro({ ...base, repro: { command: 'node -e "process.exit(2)"' } });
    expect(r.passed).toBe(false);
    expect(r.exitCode).toBe(2);
  });
});

describe('detectReproCommand', () => {
  it('uses existing repro command', async () => {
    expect(await detectReproCommand('.', { repro: { command: 'npm run y' } })).toBe('npm run y');
  });
});
