import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { NodeCategory } from '@/engine/types';
import { NODE_LIST } from '@/nodes/registry';
import {
  areAllFolded,
  foldAllCategories,
  isCategoryFolded,
  readFoldState,
  toggleCategoryFold,
} from '@/studio/paletteFold';
import { NodePaletteDrawer } from '@/studio/NodePaletteDrawer';

const ALL: NodeCategory[] = ['context', 'craft', 'execution', 'office', 'output'];

describe('palette category folding', () => {
  it('treats a category with no stored entry as expanded', () => {
    expect(isCategoryFolded({}, 'craft', false)).toBe(false);
    expect(isCategoryFolded({ craft: true }, 'context', false)).toBe(false);
  });

  it('toggles one category without touching its neighbours', () => {
    const folded = toggleCategoryFold({ office: true }, 'craft');
    expect(folded).toEqual({ office: true, craft: true });
    expect(toggleCategoryFold(folded, 'craft')).toEqual({ office: true });
  });

  it('folds every category in one move and reports it', () => {
    const all = foldAllCategories(ALL);
    expect(Object.keys(all)).toHaveLength(ALL.length);
    expect(areAllFolded(all, ALL)).toBe(true);
    expect(areAllFolded({ context: true }, ALL)).toBe(false);
    expect(areAllFolded({}, [])).toBe(false);
  });

  it('lets a search query override a fold, because a hit must never hide', () => {
    const folded = foldAllCategories(ALL);
    expect(isCategoryFolded(folded, 'execution', false)).toBe(true);
    expect(isCategoryFolded(folded, 'execution', true)).toBe(false);
  });

  it('survives a corrupt, foreign or hostile stored value', () => {
    expect(readFoldState(null)).toEqual({});
    expect(readFoldState('')).toEqual({});
    expect(readFoldState('{not json')).toEqual({});
    expect(readFoldState('[1,2,3]')).toEqual({});
    expect(readFoldState('"context"')).toEqual({});
    // only literal `true` folds: a junk value must not hide a category
    expect(readFoldState('{"context":"yes","craft":true,"office":1}')).toEqual({ craft: true });
  });

  it('renders every category open and foldable in the static markup', () => {
    const html = renderToStaticMarkup(createElement(NodePaletteDrawer));

    expect(html).toContain(`Node Palette (${NODE_LIST.length}/${NODE_LIST.length})`);
    for (const label of [
      'Context &amp; Canon',
      'Craft &amp; Structure',
      'Execution &amp; Audit',
      'Office, Notes, Calendar &amp; Web',
      'Output &amp; Bridges',
    ]) {
      expect(html).toContain(label);
    }

    // one toggle per non-empty category, all expanded by default, plus the bulk control
    const toggles = html.match(/aria-expanded="true"/g) ?? [];
    expect(toggles.length).toBe(5);
    expect(html).toContain('Collapse all');
  });
});
