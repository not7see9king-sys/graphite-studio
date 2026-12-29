import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { NODE_HANDLERS } from '@/engine/handlers/registry';
import { NODE_REGISTRY } from '@/nodes/registry';

/**
 * The dispatch contract, written down: node execution lives in one handler per node type
 * under src/engine/handlers/, and dagRunner.ts must stay a switch-free dispatcher. This test
 * is the thing that keeps the 2,100-line `if (type === ...)` chain from growing back one
 * branch at a time - every session that adds a node either adds a handler file or fails here.
 */
describe('Handler dispatch contract', () => {
  const runner = fs.readFileSync(path.resolve(__dirname, '../src/engine/dagRunner.ts'), 'utf-8');

  it('dagRunner.ts contains no node-type switch', () => {
    expect(runner).not.toMatch(/if \(type ===/);
    expect(runner).not.toMatch(/else if \(node\.data\.nodeType ===/);
  });

  it('every registered node type has a handler, and every handler is registered', () => {
    const types = Object.keys(NODE_REGISTRY);
    const missing = types.filter((t) => !NODE_HANDLERS[t]);
    expect(missing, `node types without a handler: ${missing.join(', ')}`).toEqual([]);
    const orphans = Object.keys(NODE_HANDLERS).filter((h) => !(h in NODE_REGISTRY));
    expect(orphans, `handlers with no registry entry: ${orphans.join(', ')}`).toEqual([]);
  });

  it('handlers are functions keyed one per node type', () => {
    for (const [type, fn] of Object.entries(NODE_HANDLERS)) {
      expect(typeof fn, type).toBe('function');
    }
  });
});
