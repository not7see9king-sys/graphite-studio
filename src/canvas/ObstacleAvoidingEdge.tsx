import { memo } from 'react';
import { BaseEdge, getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import { pointsToRoundedSvgPath, type Point } from '@/engine/edgeRouter';
import type { RibbonArch, RibbonMarker } from '@/theme/premiumVault';
import type { StudioStyleTokens } from '@/theme/styleEngine';

export interface SmartEdgeData {
  portType?: string;
  routedPoints?: Point[];
  routedPath?: string;
  isActive?: boolean;
  isHovered?: boolean;
  wireStyle?: Pick<
    StudioStyleTokens,
    | 'wireWidthPx'
    | 'wireIdlePattern'
    | 'wireActivePattern'
    | 'wireIdleGlow'
    | 'wireActiveGlow'
    | 'packetSpeed'
    | 'ribbonArch'
    | 'ribbonMarker'
    | 'alwaysAnimateWires'
  >;
}

const SPEED_DUR: Record<'slow' | 'normal' | 'fast', number> = {
  slow: 2.6,
  normal: 1.5,
  fast: 0.85,
};

function renderPacketMarker(
  marker: RibbonMarker,
  color: string,
  width: number,
  durSec: string,
  path: string,
  begin = '0s'
) {
  if (marker === 'none') return null;
  if (marker === 'diamond') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <polygon points="0,-4.6 4.6,0 0,4.6 -4.6,0" fill="#ffffff" stroke={color} strokeWidth={1.4} />
        <animateMotion dur={durSec} begin={begin} repeatCount="indefinite" rotate="auto" path={path} />
      </g>
    );
  }
  if (marker === 'pill') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <rect x={-6.5} y={-2.5} width={13} height={5} rx={2.5} fill="#ffffff" stroke={color} strokeWidth={1.3} />
        <animateMotion dur={durSec} begin={begin} repeatCount="indefinite" rotate="auto" path={path} />
      </g>
    );
  }
  if (marker === 'chevron') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <polyline
          points="-4,-3.6 2.4,0 -4,3.6"
          fill="none"
          stroke="#ffffff"
          strokeWidth={2.1}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <animateMotion dur={durSec} begin={begin} repeatCount="indefinite" rotate="auto" path={path} />
      </g>
    );
  }
  if (marker === 'ring') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle r={4.3} fill="none" stroke="#ffffff" strokeWidth={1.8} />
        <animateMotion dur={durSec} begin={begin} repeatCount="indefinite" path={path} />
      </g>
    );
  }
  // Default circle with crisp luminous core (no slow SVG CSS blur filter)
  return (
    <g style={{ pointerEvents: 'none' }}>
      <circle r={Math.max(3.6, width * 1.4)} fill={color} opacity={0.35}>
        <animateMotion dur={durSec} begin={begin} repeatCount="indefinite" path={path} />
      </circle>
      <circle r={Math.max(1.9, width * 0.78)} fill="#ffffff" stroke={color} strokeWidth={0.9} opacity={0.98}>
        <animateMotion dur={durSec} begin={begin} repeatCount="indefinite" path={path} />
      </circle>
    </g>
  );
}

export const ObstacleAvoidingEdge = memo(function ObstacleAvoidingEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data,
}: EdgeProps) {
  const smartData = data as SmartEdgeData | undefined;
  let path = smartData?.routedPath;

  if (smartData?.routedPoints && smartData.routedPoints.length >= 2) {
    const pts = smartData.routedPoints.map((p) => ({ ...p }));
    pts[0] = { x: sourceX, y: sourceY };
    pts[pts.length - 1] = { x: targetX, y: targetY };
    path = pointsToRoundedSvgPath(pts);
  }

  if (!path) {
    const [fallbackPath] = getSmoothStepPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      borderRadius: 8,
    });
    path = fallbackPath;
  }

  const ws = smartData?.wireStyle;
  const isActive = Boolean(smartData?.isActive);
  const isHovered = Boolean(smartData?.isHovered);
  const boosted = isActive || isHovered;
  const strokeColor = String(style?.stroke || '#38bdf8');
  const baseWidth = ws?.wireWidthPx ?? Number(style?.strokeWidth ?? 2.2);
  const w = boosted ? baseWidth + 0.65 : baseWidth;
  const idleGlow = ws?.wireIdleGlow ?? 0;
  const activeGlow = ws?.wireActiveGlow ?? 50;
  const idlePattern = ws?.wireIdlePattern ?? 'solid';
  const activePattern = ws?.wireActivePattern ?? 'packets';
  const speed = ws?.packetSpeed ?? 'normal';
  const arch: RibbonArch = ws?.ribbonArch ?? 'ribbon-flat';
  const marker: RibbonMarker = ws?.ribbonMarker ?? 'circle';
  const alwaysAnimate = Boolean(ws?.alwaysAnimateWires);

  const effectiveGlow = boosted ? Math.max(activeGlow, idleGlow + 28) : idleGlow;
  const glowOpacity = Math.min(0.88, (effectiveGlow / 100) * (boosted ? 0.85 : 0.48));
  const glowWidth = w + (boosted ? 7.2 : 4.5);

  const dashArray = isActive
    ? activePattern === 'fast-dash'
      ? '10 6'
      : undefined
    : idlePattern === 'dashed'
    ? '8 5'
    : idlePattern === 'dotted'
    ? '2.5 5.5'
    : undefined;

  const dashAnimClass = isActive
    ? activePattern === 'fast-dash'
      ? 'gr-edge-dash-fast'
      : ''
    : idlePattern === 'dashed' || idlePattern === 'dotted'
    ? speed === 'fast'
      ? 'gr-edge-dash-normal'
      : 'gr-edge-dash-slow'
    : '';

  const pulseClass = isActive
    ? activePattern === 'pulse-surge' || activePattern === 'laser'
      ? 'gr-edge-pulse-active'
      : ''
    : idlePattern === 'pulse'
    ? 'gr-edge-pulse-idle'
    : '';

  const baseDur = SPEED_DUR[speed];
  const packetDur = `${(boosted ? baseDur * 0.68 : baseDur * 1.45).toFixed(2)}s`;
  const showActivePackets = boosted && (activePattern === 'packets' || activePattern === 'laser' || isHovered);
  const showIdlePackets =
    !boosted && (alwaysAnimate || (idlePattern === 'glow' && idleGlow >= 42)) && marker !== 'none';

  const prismGradId = `gr-prism-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const mainStroke = arch === 'prismatic-band' ? `url(#${prismGradId})` : strokeColor;

  return (
    <g className="gr-smart-edge-group">
      {arch === 'prismatic-band' && (
        <defs>
          <linearGradient id={prismGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="28%" stopColor="#e879f9" />
            <stop offset="56%" stopColor="#f59e0b" />
            <stop offset="80%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#818cf8" />
          </linearGradient>
        </defs>
      )}

      {/* Outer Luminous Halo */}
      {(effectiveGlow > 0 || arch === 'plasma-core') && (
        <path
          d={path}
          fill="none"
          stroke={mainStroke}
          strokeWidth={arch === 'plasma-core' ? glowWidth + 2 : glowWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={arch === 'plasma-core' ? Math.max(0.42, glowOpacity) : glowOpacity}
          className={pulseClass}
          style={{
            filter: `blur(${boosted ? 3.5 : 2.2}px)`,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Special Multi-Layer Ribbon Architectures */}
      {arch === 'chromatic-split' && (
        <>
          <path
            d={path}
            transform="translate(-2,-1.4)"
            fill="none"
            stroke="#06b6d4"
            strokeWidth={w * 0.85}
            opacity={0.75}
            style={{ pointerEvents: 'none' }}
          />
          <path
            d={path}
            transform="translate(2,1.4)"
            fill="none"
            stroke="#ec4899"
            strokeWidth={w * 0.85}
            opacity={0.75}
            style={{ pointerEvents: 'none' }}
          />
        </>
      )}

      {arch === 'calligraphic-ribbon' && (
        <path
          d={path}
          fill="none"
          stroke={strokeColor}
          strokeWidth={w + 2.4}
          strokeLinecap="round"
          opacity={0.34}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {arch === 'glass-bar' && (
        <path
          d={path}
          fill="none"
          stroke={strokeColor}
          strokeWidth={w + 2.8}
          strokeLinecap="round"
          opacity={0.32}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {/* Main Interactive Clickable Wire */}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={18}
        className={dashAnimClass}
        style={{
          ...style,
          stroke: mainStroke,
          strokeWidth:
            arch === 'double-rail' || arch === 'hollow-channel'
              ? w + 2.2
              : arch === 'triple-rail'
              ? w + 3.0
              : arch === 'dot-beads'
              ? 1.1
              : w,
          strokeDasharray:
            arch === 'dot-beads'
              ? undefined
              : arch === 'zigzag-bolt'
              ? '14 4'
              : dashArray,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          opacity: arch === 'dot-beads' ? 0.35 : 1,
        }}
      />

      {/* Inner Architectural Channels / Overlays */}
      {(arch === 'double-rail' || arch === 'hollow-channel') && (
        <path
          d={path}
          fill="none"
          stroke="var(--gr-canvas-bg)"
          strokeWidth={Math.max(1.2, w * 0.48)}
          strokeLinecap="round"
          style={{ pointerEvents: 'none' }}
        />
      )}

      {arch === 'triple-rail' && (
        <>
          <path
            d={path}
            fill="none"
            stroke="var(--gr-canvas-bg)"
            strokeWidth={w + 0.5}
            style={{ pointerEvents: 'none' }}
          />
          <path
            d={path}
            fill="none"
            stroke={strokeColor}
            strokeWidth={Math.max(1.1, w * 0.36)}
            strokeDasharray="10 8"
            className="gr-edge-dash-normal"
            style={{ pointerEvents: 'none' }}
          />
        </>
      )}

      {arch === 'railroad-ties' && (
        <path
          d={path}
          fill="none"
          stroke={strokeColor}
          strokeWidth={w + 4.2}
          strokeDasharray="2.2 8"
          className="gr-edge-dash-slow"
          opacity={0.82}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {arch === 'dot-beads' && (
        <path
          d={path}
          fill="none"
          stroke={strokeColor}
          strokeWidth={w + 1.4}
          strokeLinecap="round"
          strokeDasharray="0.5 11"
          className="gr-edge-dash-normal"
          style={{ pointerEvents: 'none' }}
        />
      )}

      {arch === 'stitch-ribbon' && (
        <path
          d={path}
          fill="none"
          stroke="#fde68a"
          strokeWidth={1.35}
          strokeDasharray="6 5"
          className="gr-edge-dash-slow"
          opacity={0.88}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {(arch === 'metallic-sheen' || arch === 'glass-bar' || arch === 'braided-wave') && (
        <path
          d={path}
          fill="none"
          stroke="#ffffff"
          strokeWidth={Math.max(1.2, w * 0.36)}
          strokeDasharray={arch === 'braided-wave' ? '12 10' : '22 36'}
          className={boosted ? 'gr-edge-dash-fast' : 'gr-edge-dash-normal'}
          opacity={arch === 'glass-bar' ? 0.72 : 0.85}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {(arch === 'plasma-core' || (boosted && (activePattern === 'laser' || activeGlow >= 70))) && (
        <path
          d={path}
          fill="none"
          stroke="#ffffff"
          strokeWidth={Math.max(1.0, w * 0.36)}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.82}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {/* Ambient Travelling Packet when Always-Animate or Luminous Idle */}
      {showIdlePackets && renderPacketMarker(marker, strokeColor, w, packetDur, path, '0s')}

      {/* High-Energy Dual Travelling Packets on Active or Node Hover */}
      {showActivePackets && (
        <>
          {renderPacketMarker(marker, strokeColor, w, packetDur, path, '0s')}
          {renderPacketMarker(marker, strokeColor, w * 0.88, packetDur, path, '0.55s')}
        </>
      )}
    </g>
  );
});
