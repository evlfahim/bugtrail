import { randomUUID } from 'node:crypto';
import { TrailRecord, TrailStatus, CommitRef, OwnerRef, IssueRef } from './schema.js';
import { currentCommit, commitByHash } from './git.js';
import { detectReproCommand } from './repro.js';

export interface LinkInput {
  title: string;
  testName?: string;
  testFile?: string;
  command?: string;
  issueId?: string;
  issueUrl?: string;
  issueTitle?: string;
  commitHash?: string;
  ownerName?: string;
  ownerEmail?: string;
  tags?: string[];
  status?: TrailStatus;
  id?: string;
}

export function shortId(): string {
  return randomUUID().slice(0, 8);
}

async function resolveCommit(root: string, hash?: string): Promise<CommitRef | undefined> {
  if (hash) {
    const c = await commitByHash(hash, root);
    if (c) return { hash: c.hash, message: c.message, author: c.author, date: c.date };
    return { hash };
  }
  const head = await currentCommit(root);
  if (!head) return undefined;
  return { hash: head.hash, message: head.message, author: head.author, date: head.date };
}

/** Build a fully-linked trail record: test -> issue -> commit -> owner -> repro. */
export async function buildTrailRecord(root: string, input: LinkInput): Promise<TrailRecord> {
  const now = new Date().toISOString();
  const commit = await resolveCommit(root, input.commitHash);
  const owner: OwnerRef | undefined = input.ownerName
    ? { name: input.ownerName, email: input.ownerEmail }
    : commit?.author
      ? { name: commit.author }
      : undefined;
  const issue: IssueRef | undefined = input.issueId
    ? { id: input.issueId, url: input.issueUrl, title: input.issueTitle }
    : undefined;
  const testCommand = input.command;
  const rec: TrailRecord = {
    id: input.id ?? shortId(),
    title: input.title,
    status: input.status ?? 'open',
    test: { name: input.testName ?? 'unknown test', file: input.testFile, command: testCommand },
    issue,
    commit,
    owner,
    repro: { command: testCommand ?? '' },
    tags: input.tags?.length ? input.tags : undefined,
    createdAt: now,
    updatedAt: now,
  };
  const reproCommand = await detectReproCommand(root, rec);
  rec.repro = { command: reproCommand };
  if (!rec.test.command) rec.test.command = reproCommand;
  return rec;
}

/** Fill missing refs on an existing record (commit, owner, repro). */
export async function linkRecord(root: string, rec: TrailRecord): Promise<TrailRecord> {
  const next: TrailRecord = { ...rec, test: { ...rec.test } };
  if (!next.commit) {
    const c = await resolveCommit(root);
    if (c) next.commit = c;
  }
  if (!next.owner && next.commit?.author) next.owner = { name: next.commit.author };
  if (!next.repro?.command?.trim()) {
    const cmd = await detectReproCommand(root, next);
    next.repro = { ...next.repro, command: cmd };
  }
  if (!next.test.command) next.test.command = next.repro.command;
  next.updatedAt = new Date().toISOString();
  return next;
}
