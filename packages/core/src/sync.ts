import { loadTrail, saveTrail } from './storage.js';
import { validateTrail } from './validate.js';
import { TrailFile, TrailRecord } from './schema.js';

export interface TrackerIssue {
  title: string;
  body: string;
  labels: string[];
  state: 'open' | 'closed';
}

/** Export the trail as a JSON backup string. */
export async function exportBackup(root: string): Promise<string> {
  const trail = await loadTrail(root);
  return JSON.stringify(trail, null, 2) + '\n';
}

/** Import a JSON backup. mode 'merge' adds records whose id is not present; 'replace' overwrites. */
export async function importBackup(root: string, json: string, mode: 'merge' | 'replace' = 'merge'): Promise<{ added: number; skipped: number; total: number }> {
  const parsed = JSON.parse(json);
  const res = validateTrail(parsed);
  if (!res.valid) throw new Error(`Invalid backup:\n${res.errors.join('\n')}`);
  const incoming = parsed as TrailFile;
  if (mode === 'replace') {
    await saveTrail(root, incoming);
    return { added: incoming.records.length, skipped: 0, total: incoming.records.length };
  }
  const trail = await loadTrail(root);
  const existing = new Set(trail.records.map(r => r.id));
  let added = 0, skipped = 0;
  for (const r of incoming.records) {
    if (existing.has(r.id)) { skipped++; continue; }
    trail.records.push(r);
    added++;
  }
  await saveTrail(root, trail);
  return { added, skipped, total: trail.records.length };
}

/** Convert a record to a tracker-ready issue (GitHub/GitLab/Jira-ish). */
export function recordToIssue(rec: TrailRecord): TrackerIssue {
  const lines: string[] = [];
  lines.push(`**Test:** \`${rec.test.name}\``);
  if (rec.test.file) lines.push(`**File:** \`${rec.test.file}\``);
  if (rec.test.command) lines.push(`**Command:** \`${rec.test.command}\``);
  if (rec.commit) lines.push(`**Commit:** \`${rec.commit.hash.slice(0, 7)}\`${rec.commit.message ? ` — ${rec.commit.message}` : ''}`);
  if (rec.owner) lines.push(`**Owner:** ${rec.owner.name}${rec.owner.email ? ` <${rec.owner.email}>` : ''}`);
  if (rec.repro?.command) lines.push(`**Repro:** \`${rec.repro.command}\``);
  if (rec.repro?.lastResult) lines.push(`**Last result:** ${rec.repro.lastResult} (${rec.repro.lastRunAt ?? 'unknown'})`);
  if (rec.issue) lines.push(`**Issue:** ${rec.issue.id}${rec.issue.url ? ` — ${rec.issue.url}` : ''}`);
  lines.push('', `_BugTrail id: ${rec.id} · status: ${rec.status}_`);
  return {
    title: rec.title,
    body: lines.join('\n'),
    labels: ['bugtrail', rec.status, ...(rec.tags ?? [])],
    state: rec.status === 'fixed' || rec.status === 'wontfix' ? 'closed' : 'open',
  };
}

/** Export all records as a markdown issue list (paste into any tracker). */
export async function exportTrackerMarkdown(root: string): Promise<string> {
  const trail = await loadTrail(root);
  if (trail.records.length === 0) return '# BugTrail\n\n_No records._\n';
  const out: string[] = ['# BugTrail', ''];
  for (const r of trail.records) {
    const i = recordToIssue(r);
    out.push(`## ${i.title}`, '', `- **State:** ${i.state}`, `- **Labels:** ${i.labels.join(', ')}`, '', i.body, '');
  }
  return out.join('\n');
}

/** Export all records as a JSON array of tracker issues. */
export async function exportTrackerJson(root: string): Promise<string> {
  const trail = await loadTrail(root);
  return JSON.stringify(trail.records.map(recordToIssue), null, 2) + '\n';
}

/** Full sync: JSON backup + tracker export. Returns both payloads. */
export async function syncAll(root: string): Promise<{ backup: string; trackerMarkdown: string; trackerJson: string }> {
  return {
    backup: await exportBackup(root),
    trackerMarkdown: await exportTrackerMarkdown(root),
    trackerJson: await exportTrackerJson(root),
  };
}
