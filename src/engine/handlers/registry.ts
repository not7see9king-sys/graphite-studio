import type { NodeHandler } from './context';
import { HANDLERS as fictionNodes } from './fictionNodes';
import { HANDLERS as voiceNodes } from './voiceNodes';
import { HANDLERS as auditNodes } from './auditNodes';
import { HANDLERS as studioNodes } from './studioNodes';
import { HANDLERS as coderLane } from './coderLane';
import { HANDLERS as mediaOps } from './mediaOps';
import { HANDLERS as opsNodes } from './opsNodes';
import { HANDLERS as legalNodes } from './legalNodes';
import { HANDLERS as publishNodes } from './publishNodes';

export const NODE_HANDLERS: Record<string, NodeHandler> = {
  ...fictionNodes,
  ...voiceNodes,
  ...auditNodes,
  ...studioNodes,
  ...coderLane,
  ...mediaOps,
  ...opsNodes,
  ...legalNodes,
  ...publishNodes,
};
