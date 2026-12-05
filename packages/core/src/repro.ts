import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TrailRecord } from './schema.js';
import { runTestCommand } from './testrunner.js';

export interface ReproResult {
  command: string;
  passed: boolean;
  exitCode: number;
  output: string;
  durationMs: number;
  ranAt: string;
}

/** Build the exact repro command for a record. */
export function generateReproCommand(rec: TrailRecord): string {
  if (rec.repro?.command?.trim()) return rec.repro.command.trim();
  if (rec.test.command?.trim()) return rec.test.command.trim();
  if (rec.test.file) {
    const file = rec.test.file;
    if (file.endsWith('.test.ts') || file.endsWith('.test.js') || file.endsWith('.spec.ts') || file.endsWith('.spec.js')) {
      return `npx vitest run ${file}`;
    }
    return `npx vitest run ${file}`;
  }
  return 'npm test';
}

/** Detect the project's test runner from package.json and build a repro command. */
export async function detectReproCommand(root: string, rec?: Partial<TrailRecord>): Promise<string> {
  if (rec?.repro?.command?.trim()) return rec.repro.command.trim();
  if (rec?.test?.command?.trim()) return rec.test.command.trim();
  let pkg: any = null;
  try {
    pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  } catch { /* ignore */ }
  const testScript = pkg?.scripts?.test;
  const file = rec?.test?.file;
  if (testScript && file) {
    // append file arg to the test script when the runner supports it
    return `npm test -- ${file}`;
  }
  if (testScript) return 'npm test';
  if (file) return `npx vitest run ${file}`;
  return 'npm test';
}

/** Run the repro command and return a structured result. */
export async function runRepro(rec: TrailRecord, cwd = process.cwd(), timeoutMs = 120_000): Promise<ReproResult> {
  const command = generateReproCommand(rec);
  const start = Date.now();
  const failure = await runTestCommand(command, cwd, timeoutMs);
  return {
    command,
    passed: failure.passed,
    exitCode: failure.exitCode,
    output: failure.output,
    durationMs: Date.now() - start,
    ranAt: new Date().toISOString(),
  };
}
