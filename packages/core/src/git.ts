import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface GitCommit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  email?: string;
  date: string;
}

export interface GitStatus {
  branch: string;
  detached: boolean;
  staged: string[];
  unstaged: string[];
  untracked: string[];
  clean: boolean;
}

export interface BlameLine {
  hash: string;
  author: string;
  date: string;
  line: number;
  content: string;
}

async function git(args: string[], cwd: string): Promise<string> {
  const { stdout } = await execFileAsync('git', args, { cwd, maxBuffer: 10 * 1024 * 1024 });
  return stdout;
}

export async function repoRoot(cwd = process.cwd()): Promise<string | null> {
  try {
    const out = await git(['rev-parse', '--show-toplevel'], cwd);
    return out.trim() || null;
  } catch {
    return null;
  }
}

export async function isGitRepo(cwd = process.cwd()): Promise<boolean> {
  return (await repoRoot(cwd)) !== null;
}

export async function currentCommit(cwd = process.cwd()): Promise<GitCommit | null> {
  try {
    const out = await git(['log', '-1', '--format=%H%n%h%n%an%n%ae%n%aI%n%s'], cwd);
    const [hash, shortHash, author, email, date, ...msg] = out.split('\n');
    if (!hash) return null;
    return { hash, shortHash, author: author ?? '', email: email || undefined, date: date ?? '', message: msg.join('\n').trim() };
  } catch {
    return null;
  }
}

export async function log(cwd = process.cwd(), max = 10): Promise<GitCommit[]> {
  try {
    const out = await git(['log', `-${max}`, '--format=%H%n%h%n%an%n%ae%n%aI%n%s'], cwd);
    const blocks = out.trim().split(/\n(?=[0-9a-f]{40}\n)/).filter(Boolean);
    const commits: GitCommit[] = [];
    for (const b of blocks) {
      const [hash, shortHash, author, email, date, ...msg] = b.split('\n');
      if (!hash) continue;
      commits.push({ hash, shortHash, author: author ?? '', email: email || undefined, date: date ?? '', message: msg.join('\n').trim() });
    }
    return commits;
  } catch {
    return [];
  }
}

export async function blame(file: string, line: number, cwd = process.cwd()): Promise<BlameLine | null> {
  try {
    const out = await git(['blame', '-L', `${line},${line}`, '--porcelain', '--', file], cwd);
    const first = out.split('\n')[0];
    const hash = first.split(' ')[0];
    let author = '', date = '', content = '';
    for (const l of out.split('\n').slice(1)) {
      if (l.startsWith('author ')) author = l.slice(7);
      else if (l.startsWith('author-mail ')) { /* skip */ }
      else if (l.startsWith('author-time ')) { /* skip */ }
      else if (l.startsWith('author-tz ')) { /* skip */ }
      else if (l.startsWith('\t')) content = l.slice(1);
    }
    // get date via log
    try {
      const d = await git(['log', '-1', '--format=%aI', hash], cwd);
      date = d.trim();
    } catch { /* ignore */ }
    if (!hash) return null;
    return { hash, author, date, line, content };
  } catch {
    return null;
  }
}

export async function status(cwd = process.cwd()): Promise<GitStatus | null> {
  try {
    const branchOut = await git(['branch', '--show-current'], cwd);
    const branch = branchOut.trim();
    const detached = branch === '';
    const porcelain = await git(['status', '--porcelain=v1', '-b'], cwd);
    const lines = porcelain.split('\n').filter(Boolean);
    const staged: string[] = [], unstaged: string[] = [], untracked: string[] = [];
    for (const l of lines) {
      if (l.startsWith('## ')) continue;
      const x = l[0], y = l[1];
      const file = l.slice(3);
      if (x === '?' && y === '?') untracked.push(file);
      else {
        if (x !== ' ' && x !== '?') staged.push(file);
        if (y !== ' ' && y !== '?') unstaged.push(file);
      }
    }
    return {
      branch: detached ? '(detached)' : branch,
      detached,
      staged,
      unstaged,
      untracked,
      clean: staged.length === 0 && unstaged.length === 0 && untracked.length === 0,
    };
  } catch {
    return null;
  }
}

export async function commitByHash(hash: string, cwd = process.cwd()): Promise<GitCommit | null> {
  try {
    const out = await git(['log', '-1', '--format=%H%n%h%n%an%n%ae%n%aI%n%s', hash], cwd);
    const [h, shortHash, author, email, date, ...msg] = out.split('\n');
    if (!h) return null;
    return { hash: h, shortHash, author: author ?? '', email: email || undefined, date: date ?? '', message: msg.join('\n').trim() };
  } catch {
    return null;
  }
}
