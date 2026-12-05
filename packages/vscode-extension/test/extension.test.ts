import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initTrail, addRecord, loadTrail, buildTrailRecord, TrailRecord } from '@bugtrail/core';
import { TrailTreeProvider, TrailTreeItem } from '../src/treeProvider';
import * as vscode from 'vscode';

let root: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'bugtrail-ext-')); await initTrail(root); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

describe('TrailTreeProvider', () => {
  it('returns items for records', async () => {
    const rec = await buildTrailRecord(root, { title: 'Bug A', testName: 't' });
    await addRecord(root, rec);
    (vscode as any).workspace.workspaceFolders = [{ uri: { fsPath: root } }];
    const provider = new TrailTreeProvider();
    const items = await provider.getChildren();
    expect(items).toHaveLength(1);
    expect(items[0]).toBeInstanceOf(TrailTreeItem);
    expect(items[0].record.title).toBe('Bug A');
  });

  it('returns empty when no workspace', async () => {
    (vscode as any).workspace.workspaceFolders = [];
    const provider = new TrailTreeProvider();
    expect(await provider.getChildren()).toEqual([]);
  });
});

describe('TrailTreeItem', () => {
  it('sets description and command', () => {
    const rec: TrailRecord = { id: 'x', title: 'T', status: 'open', test: { name: 't' }, createdAt: '', updatedAt: '' };
    const item = new TrailTreeItem(rec);
    expect(item.description).toBe('[open]');
    expect((item.command as any).command).toBe('bugtrail.show');
  });
});
