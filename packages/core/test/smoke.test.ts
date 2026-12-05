import { describe, it, expect } from 'vitest';
import { BUGTRAIL_VERSION } from '../src/index.js';

describe('smoke', () => {
  it('exposes a version', () => {
    expect(BUGTRAIL_VERSION).toBe('0.1.0');
  });

  it('fails intentionally until core is implemented', () => {
    expect(true).toBe(false);
  });
});
