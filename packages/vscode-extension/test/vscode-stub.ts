export class EventEmitter<T = any> {
  private listeners: Array<(e: T) => void> = [];
  event = (listener: (e: T) => void) => { this.listeners.push(listener); return { dispose: () => {} }; };
  fire(e: T) { for (const l of this.listeners) l(e); }
  dispose() {}
}
export class TreeItem {
  label?: any; description?: any; tooltip?: any; iconPath?: any; command?: any;
  constructor(label: any, public collapsibleState?: any) { this.label = label; }
}
export class ThemeIcon { constructor(public id: string) {} }
export const TreeItemCollapsibleState = { None: 0, Collapsed: 1, Expanded: 2 };
export const StatusBarAlignment = { Left: 1, Right: 2 };
export const ProgressLocation = { Notification: 15 };
export const workspace = { workspaceFolders: [] as any[], openTextDocument: async (o: any) => o, showTextDocument: async () => {} };
export const window = {
  createTreeView: () => ({ dispose() {} }),
  createStatusBarItem: () => ({ text: '', tooltip: '', command: '', show() {}, hide() {}, dispose() {} }),
  showErrorMessage: async () => undefined,
  showInformationMessage: async () => undefined,
  showWarningMessage: async () => undefined,
  showInputBox: async () => undefined,
  showQuickPick: async () => undefined,
  withProgress: async (_o: any, task: () => Promise<any>) => task(),
};
export const commands = { registerCommand: () => ({ dispose() {} }) };
