import { describe, it, expect } from 'vitest';
import { parseTestOutput, runTestCommand } from '../src/testrunner.js';

describe('parseTestOutput', () => {
  it('parses vitest-style failure', () => {
    const out = ' FAIL  src/foo.test.ts > bar > baz\nAssertionError: expected 1 to be 2\n';
    const r = parseTestOutput(out, 'npm test', 1);
    expect(r.passed).toBe(false);
    expect(r.file).toBe('src/foo.test.ts');
    expect(r.name).toContain('bar');
  });

  it('parses plain mocha-style failure', () => {
    const out = '  ✗ should work\n    at test.js:1:1\n';
    const r = parseTestOutput(out, 'npm test', 1);
    expect(r.name).toContain('should work');
  });

  it('marks passing run', () => {
    const r = parseTestOutput('all tests passed', 'npm test', 0);
    expect(r.passed).toBe(true);
  });
});

describe('runTestCommand', () => {
  it('captures failing command', async () => {
    const r = await runTestCommand('node -e "console.log(\'FAIL  x.test.ts > y\'); process.exit(1)"');
    expect(r.passed).toBe(false);
    expect(r.exitCode).toBe(1);
    expect(r.file).toBe('x.test.ts');
  });

  it('captures passing command', async () => {
    const r = await runTestCommand('node -e "console.log(\'ok\')"');
    expect(r.passed).toBe(true);
    expect(r.exitCode).toBe(0);
  });
});
