import { stripLockMarkers } from './lockGuard';
import type { StudioEdge, StudioNode } from './types';

export function exportMarkdown(title: string, body: string): string {
  const clean = stripLockMarkers(body).trim();
  return `# ${title || 'Untitled Manuscript'}\n\n${clean}\n`;
}

export function exportPlainText(title: string, body: string): string {
  const clean = stripLockMarkers(body)
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .trim();
  return `${(title || 'UNTITLED').toUpperCase()}\n${'='.repeat(40)}\n\n${clean}\n`;
}

export function exportFountain(title: string, author: string, body: string): string {
  const clean = stripLockMarkers(body).trim();
  return [
    `Title: ${title || 'Untitled Script'}`,
    `Credit: Written by`,
    `Author: ${author || 'Author'}`,
    `Draft date: ${new Date().toISOString().slice(0, 10)}`,
    ``,
    clean,
    ``,
  ].join('\n');
}

export function exportWorkflowBundle(
  name: string,
  nodes: StudioNode[],
  edges: StudioEdge[]
): string {
  // Strip any accidental runtime secrets; preserve graph structure and user fields
  const sanitizedNodes = nodes.map((n) => ({
    ...n,
    data: {
      ...n.data,
      status: 'idle' as const,
      errorMessage: undefined,
    },
  }));
  return JSON.stringify(
    {
      schemaVersion: 1,
      name,
      exportedAt: new Date().toISOString(),
      nodes: sanitizedNodes,
      edges,
    },
    null,
    2
  );
}
