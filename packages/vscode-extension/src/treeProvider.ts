import * as vscode from 'vscode';
import { loadTrail, TrailRecord } from '@bugtrail/core';

export class TrailTreeItem extends vscode.TreeItem {
  constructor(public readonly record: TrailRecord) {
    super(record.title, vscode.TreeItemCollapsibleState.None);
    this.description = `[${record.status}]`;
    this.tooltip = `${record.title}\ntest: ${record.test.name}\n${record.owner?.name ? `owner: ${record.owner.name}` : ''}`;
    this.iconPath = record.status === 'fixed' ? new vscode.ThemeIcon('check') : record.status === 'open' ? new vscode.ThemeIcon('bug') : new vscode.ThemeIcon('sync~spin');
    this.command = { command: 'bugtrail.show', title: 'Show', arguments: [this] };
  }
}

export class TrailTreeProvider implements vscode.TreeDataProvider<TrailTreeItem> {
  private _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChange.event;

  refresh() { this._onDidChange.fire(); }

  private root(): string | undefined {
    return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  }

  async getChildren(): Promise<TrailTreeItem[]> {
    const root = this.root();
    if (!root) return [];
    const trail = await loadTrail(root);
    return trail.records.map(r => new TrailTreeItem(r));
  }

  getTreeItem(item: TrailTreeItem): vscode.TreeItem { return item; }
  getParent(): undefined { return undefined; }
}
