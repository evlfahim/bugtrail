import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

export interface TestFailure {
  name: string;
  file?: string;
  command: string;
  output: string;
  exitCode: number;
  passed: boolean;
}

const FAIL_LINE = /(?:FAIL|✕|×|✗|✖)\s+(.+)$/;
const FILE_RE = /([\w./-]+\.(?:test|spec)\.[jt]sx?)/;

export function parseTestOutput(output: string, command: string, exitCode: number): TestFailure {
  const lines = output.split('\n');
  let name = '';
  let file: string | undefined;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(FAIL_LINE);
    if (m) {
      const rest = m[1];
      const fileMatch = rest.match(FILE_RE);
      if (fileMatch) {
        file = fileMatch[1];
        const after = rest.slice(fileMatch.index! + fileMatch[0].length).replace(/^[\s>:-]+/, '').trim();
        name = after || rest.replace(FILE_RE, '').replace(/^[\s>:-]+/, '').trim();
      } else {
        name = rest.trim();
      }
      if (name) break;
    }
  }
  if (!name) {
    const anyFile = output.match(FILE_RE);
    if (anyFile) file = anyFile[1];
    name = 'unknown test';
  }
  return { name, file, command, output, exitCode, passed: exitCode === 0 };
}

export async function runTestCommand(command: string, cwd = process.cwd(), timeoutMs = 120_000): Promise<TestFailure> {
  let stdout = '', stderr = '', exitCode = 0;
  try {
    const res = await execAsync(command, { cwd, timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024 });
    stdout = res.stdout; stderr = res.stderr;
  } catch (err: any) {
    stdout = err.stdout ?? '';
    stderr = err.stderr ?? '';
    exitCode = typeof err.code === 'number' ? err.code : 1;
  }
  const output = (stdout + (stderr ? '\n' + stderr : '')).trim();
  return parseTestOutput(output, command, exitCode);
}
