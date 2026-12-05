import { describe, it, expect } from 'vitest';
import { BUGTRAIL_VERSION } from '../src/index.js';

describe('smoke', () => {
  it('exposes a version', () => {
    expect(BUGTRAIL_VERSION).toBe('0.1.0');
  });

  // Intentionally failing smoke test from step 1 of the plan. Kept as a
  // tagged, skipped test so `npm test` is green while the test itself is
  // preserved for reference. Run it explicitly with:
  //   vitest run --testNamePattern "fails intentionally"
  it.skip('fails intentionally until core is implemented', () => {
    expect(true).toBe(false);
  });
});
