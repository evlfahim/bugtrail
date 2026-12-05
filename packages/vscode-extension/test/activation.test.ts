import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initTrail, addRecord, buildTrailRecord } from '@bugtrail/core';
import * as vscode from 'vscode';
import { activate, deactivate } from '../src/extension';

/**
 * Activation smoke test: exercises the real `activate()` entry point that
 * VS Code calls when the extension loads, against a stubbed `vscode` API
 * (aliased via vitest.config.ts). It proves the extension:
 *   - creates the `bugtrail.trail` tree view,
 *   - registers all four contributed commands,
 *   - creates and shows the status bar with the open-record count,
 *   - disposes cleanly via context.subscriptions.
 *
 * For a check in a *real* VS Code host, see the "Activation smoke check"
 * section of the README (F5 Extension Development Host).
 */

interface RegisteredCommand { id: string; handler: (...args: any[]) => any }

let root: string;
let registered: Map<string, RegisteredCommand>;
let treeViews: Array<{ id: string }>;
let statusBars: any[];

function makeContext() {
  const subscriptions: Array<{ dispose(): void }> = [];
  return { subscriptions, extensionUri: { fsPath: root } } as any;
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'bugtrail-activate-'));
  await initTrail(root);
  const rec = await buildTrailRecord(root, { title: 'Activation bug', testName: 'activate', command: 'node -e "process.exit(0)"' });
  await addRecord(root, rec);

  registered = new Map();
  treeViews = [];
  statusBars = [];

  (vscode as any).workspace.workspaceFolders = [{ uri: { fsPath: root } }];
  (vscode as any).commands.registerCommand = (id: string, handler: (...args: any[]) => any) => {
    const entry = { id, handler };
    registered.set(id, entry);
    return { dispose() { registered.delete(id); } };
  };
  (vscode as any).window.createTreeView = (id: string) => {
    const view = { id, dispose() {} };
    treeViews.push(view);
    return view;
  };
  (vscode as any).window.createStatusBarItem = () => {
    const bar = { text: '', tooltip: '', command: '', shown: false, show() { bar.shown = true; }, hide() {}, dispose() {} };
    statusBars.push(bar);
    return bar;
  };
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('extension activation', () => {
  it('activate() registers all contributed commands', () => {
    activate(makeContext());
    expect([...registered.keys()].sort()).toEqual([
      'bugtrail.add', 'bugtrail.refresh', 'bugtrail.repro', 'bugtrail.show',
    ]);
  });

  it('activate() creates the bugtrail.trail tree view', () => {
    activate(makeContext());
    expect(treeViews.map(v => v.id)).toContain('bugtrail.trail');
  });

  it('activate() shows the status bar with the open-record count', async () => {
    activate(makeContext());
    // refresh() is async; let it settle
    await new Promise(r => setTimeout(r, 50));
    expect(statusBars.length).toBeGreaterThan(0);
    const bar = statusBars[0];
    expect(bar.shown).toBe(true);
    expect(bar.text).toContain('BugTrail');
    expect(bar.text).toContain('1 open');
    expect(bar.command).toBe('bugtrail.refresh');
  });

  it('registered bugtrail.refresh command re-reads the trail', async () => {
    activate(makeContext());
    await new Promise(r => setTimeout(r, 50));
    // add a second record, then run the refresh handler
    const rec2 = await buildTrailRecord(root, { title: 'Second bug', testName: 'second' });
    await addRecord(root, rec2);
    await registered.get('bugtrail.refresh')!.handler();
    await new Promise(r => setTimeout(r, 50));
    expect(statusBars[0].text).toContain('2 open');
  });

  it('subscriptions are disposed on deactivate path', () => {
    const ctx = makeContext();
    activate(ctx);
    expect(ctx.subscriptions.length).toBeGreaterThan(0);
    for (const sub of ctx.subscriptions) sub.dispose();
    expect(registered.size).toBe(0);
    // deactivate() must exist and be callable (VS Code calls it on shutdown)
    expect(() => deactivate()).not.toThrow();
  });
});