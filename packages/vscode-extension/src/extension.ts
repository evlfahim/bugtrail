import * as vscode from 'vscode';
import {
  initTrail, loadTrail, addRecord, findRecord, updateRecord,
  buildTrailRecord, runRepro, TrailRecord, TrailStatus, TRAIL_STATUSES,
} from '@bugtrail/core';
import { TrailTreeProvider, TrailTreeItem } from './treeProvider';

export function activate(context: vscode.ExtensionContext) {
  const provider = new TrailTreeProvider();
  const tree = vscode.window.createTreeView('bugtrail.trail', { treeDataProvider: provider });
  context.subscriptions.push(tree);

  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.command = 'bugtrail.refresh';
  context.subscriptions.push(statusBar);

  const workspaceRoot = (): string | undefined => vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

  const refresh = async () => {
    const root = workspaceRoot();
    if (!root) { statusBar.text = '$(bug) BugTrail'; statusBar.tooltip = 'Open a folder'; statusBar.show(); return; }
    const trail = await loadTrail(root);
    const open = trail.records.filter(r => r.status === 'open').length;
    statusBar.text = `$(bug) BugTrail: ${open} open`;
    statusBar.tooltip = `${trail.records.length} record(s), ${open} open`;
    statusBar.show();
    provider.refresh();
  };

  context.subscriptions.push(vscode.commands.registerCommand('bugtrail.refresh', refresh));

  context.subscriptions.push(vscode.commands.registerCommand('bugtrail.add', async () => {
    const root = workspaceRoot();
    if (!root) return vscode.window.showErrorMessage('BugTrail: open a folder first');
    const title = await vscode.window.showInputBox({ prompt: 'Bug title', placeHolder: 'e.g. Login fails with 500' });
    if (!title) return;
    const testName = await vscode.window.showInputBox({ prompt: 'Failing test name (optional)' });
    const issue = await vscode.window.showInputBox({ prompt: 'Issue id (optional)' });
    const rec = await buildTrailRecord(root, { title, testName: testName || undefined, issueId: issue || undefined });
    await initTrail(root);
    await addRecord(root, rec);
    vscode.window.showInformationMessage(`BugTrail: added ${rec.id} — ${rec.title}`);
    refresh();
  }));

  context.subscriptions.push(vscode.commands.registerCommand('bugtrail.show', async (item?: TrailTreeItem) => {
    const root = workspaceRoot();
    if (!root) return;
    let rec: TrailRecord | null = item?.record ?? null;
    if (!rec) {
      const trail = await loadTrail(root);
      if (trail.records.length === 0) return vscode.window.showInformationMessage('BugTrail: no records yet');
      const pick = await vscode.window.showQuickPick(trail.records.map(r => ({ label: r.title, description: `[${r.status}] ${r.id}`, rec: r })), { placeHolder: 'Select a bug' });
      if (!pick) return;
      rec = pick.rec;
    }
    const lines = [
      `id: ${rec.id}`,
      `title: ${rec.title}`,
      `status: ${rec.status}`,
      `test: ${rec.test.name}${rec.test.file ? ` (${rec.test.file})` : ''}`,
      `command: ${rec.test.command ?? rec.repro?.command ?? '-'}`,
      rec.issue ? `issue: ${rec.issue.id}${rec.issue.url ? ` ${rec.issue.url}` : ''}` : null,
      rec.commit ? `commit: ${rec.commit.hash}${rec.commit.message ? ` ${rec.commit.message}` : ''}` : null,
      rec.owner ? `owner: ${rec.owner.name}${rec.owner.email ? ` <${rec.owner.email}>` : ''}` : null,
      rec.repro ? `repro: ${rec.repro.command}` : null,
      rec.repro?.lastResult ? `last result: ${rec.repro.lastResult} (${rec.repro.lastRunAt})` : null,
      rec.tags?.length ? `tags: ${rec.tags.join(', ')}` : null,
    ].filter(Boolean).join('\n');
    const doc = await vscode.workspace.openTextDocument({ content: lines, language: 'plaintext' });
    await vscode.window.showTextDocument(doc, { preview: true });
  }));

  context.subscriptions.push(vscode.commands.registerCommand('bugtrail.repro', async (item?: TrailTreeItem) => {
    const root = workspaceRoot();
    if (!root) return;
    let rec: TrailRecord | null = item?.record ?? null;
    if (!rec) {
      const trail = await loadTrail(root);
      if (trail.records.length === 0) return vscode.window.showInformationMessage('BugTrail: no records yet');
      const pick = await vscode.window.showQuickPick(trail.records.map(r => ({ label: r.title, description: `[${r.status}] ${r.id}`, rec: r })), { placeHolder: 'Select a bug to repro' });
      if (!pick) return;
      rec = pick.rec;
    }
    await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `BugTrail: running repro for ${rec.title}` }, async () => {
      const result = await runRepro(rec, root);
      const patch: Partial<TrailRecord> = {
        repro: { ...rec.repro, command: result.command, lastRunAt: result.ranAt, lastResult: result.passed ? 'pass' : 'fail', lastOutput: result.output.slice(0, 4000) },
        status: result.passed ? 'fixed' : rec.status,
      };
      await updateRecord(root, rec.id, patch);
      if (result.passed) {
        vscode.window.showInformationMessage(`BugTrail: repro passed (${result.durationMs}ms) — marked fixed`);
      } else {
        vscode.window.showWarningMessage(`BugTrail: repro failed (${result.durationMs}ms) — ${result.command}`);
      }
      refresh();
    });
  }));

  refresh();
}

export function deactivate() {}
