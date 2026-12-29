import { describe, expect, it } from 'vitest';
import { getPolylineMidpoint, pointsToJaggedSvgPath } from '@/canvas/ObstacleAvoidingEdge';
import { getPortHandleClass, getPortSigil } from '@/canvas/proseNodeMeta';

describe('Graphite Studio sculpted connectors & port geometry', () => {
  it('generates deterministic jagged SVG lightning paths while pinning start and end anchors', () => {
    const pts = [
      { x: 10, y: 20 },
      { x: 190, y: 20 },
      { x: 190, y: 140 },
    ];
    const d = pointsToJaggedSvgPath(pts, 6.5, 22);
    expect(d.startsWith('M 10.0 20.0 ')).toBe(true);
    expect(d.endsWith('L 190.0 140.0')).toBe(true);
    // Must contain extra alternating zigzag vertices beyond the 3 base waypoints
    const segments = d.split('L ').length - 1;
    expect(segments).toBeGreaterThan(8);
  });

  it('computes true arc-length midpoint along multi-segment polylines', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    const mid = getPolylineMidpoint(pts);
    expect(mid.x).toBeCloseTo(100, 1);
    expect(mid.y).toBeCloseTo(0, 1);
  });

  it('maps every semantic port type to a distinct geometric handle class and sigil', () => {
    expect(getPortHandleClass('NEGATIVE')).toBe('gr-handle-spike');
    expect(getPortHandleClass('AUDIT')).toBe('gr-handle-spike');
    expect(getPortHandleClass('BEAT')).toBe('gr-handle-diamond');
    expect(getPortHandleClass('CANON')).toBe('gr-handle-hex');
    expect(getPortHandleClass('CODE')).toBe('gr-handle-hex');
    expect(getPortHandleClass('PROSE')).toBe('gr-handle-socket');
    expect(getPortHandleClass('VOICE')).toBe('gr-handle-socket');
    expect(getPortHandleClass('PAYLOAD')).toBe('gr-handle-square');

    expect(getPortSigil('NEGATIVE')).toBe('▲');
    expect(getPortSigil('BEAT')).toBe('◆');
    expect(getPortSigil('CANON')).toBe('⬡');
    expect(getPortSigil('PROSE')).toBe('●');
  });
});
