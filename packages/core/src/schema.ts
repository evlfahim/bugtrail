export const TRAIL_STATUSES = ['open', 'reproducing', 'fixed', 'wontfix'] as const;
export type TrailStatus = typeof TRAIL_STATUSES[number];

export interface TestRef {
  name: string;
  file?: string;
  command?: string;
}

export interface IssueRef {
  id: string;
  url?: string;
  title?: string;
}

export interface CommitRef {
  hash: string;
  message?: string;
  author?: string;
  date?: string;
}

export interface OwnerRef {
  name: string;
  email?: string;
}

export interface ReproRef {
  command: string;
  lastRunAt?: string;
  lastResult?: 'pass' | 'fail';
  lastOutput?: string;
}

export interface TrailRecord {
  id: string;
  title: string;
  status: TrailStatus;
  test: TestRef;
  issue?: IssueRef;
  commit?: CommitRef;
  owner?: OwnerRef;
  repro?: ReproRef;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TrailFile {
  version: 1;
  records: TrailRecord[];
}

export function emptyTrail(): TrailFile {
  return { version: 1, records: [] };
}
