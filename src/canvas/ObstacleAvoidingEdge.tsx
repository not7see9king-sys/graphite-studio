import { memo } from 'react';
import { BaseEdge, getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import { pointsToRoundedSvgPath, type Point } from '@/engine/edgeRouter';
import type { StudioStyleTokens } from '@/theme/styleEngine';

export interface SmartEdgeData {
  portType?: string;
  routedPoints?: Point[];
  routedPath?: string;
  isActive?: boolean;
  wireStyle?: Pick<
    StudioStyleTokens,
    | 'wireWidthPx'
    | 'wireIdlePattern'
    | 'wireActivePattern'
    | 'wireIdleGlow'
    | 'wireActiveGlow'
    | 'packetSpeed'
  >;
}

const SPEED_DUR: Record<'slow' | 'normal' | 'fast', string> = {
  slow: '2.6s',
  normal: '1.5s',
  fast: '0.85s',
};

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
  const strokeColor = String(style?.stroke || '#38bdf8');
  const baseWidth = ws?.wireWidthPx ?? Number(style?.strokeWidth ?? 2.2);
  const idleGlow = ws?.wireIdleGlow ?? 0;
  const activeGlow = ws?.wireActiveGlow ?? 50;
  const idlePattern = ws?.wireIdlePattern ?? 'solid';
  const activePattern = ws?.wireActivePattern ?? 'packets';
  const speed = ws?.packetSpeed ?? 'normal';

  const effectiveGlow = isActive ? Math.max(activeGlow, idleGlow + 25) : idleGlow;
  const glowOpacity = Math.min(0.85, (effectiveGlow / 100) * (isActive ? 0.85 : 0.45));
  const glowWidth = baseWidth + (isActive ? 7 : 4.5);

  const dashArray = isActive
    ? activePattern === 'fast-dash'
      ? '10 6'
      : activePattern === 'packets'
      ? undefined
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

  const showPackets = isActive && (activePattern === 'packets' || activePattern === 'laser');
  const showIdleSubtlePacket = !isActive && idlePattern === 'glow' && idleGlow >= 45;
  const packetDur = SPEED_DUR[speed];

  return (
    <g className="gr-smart-edge-group">
      {/* Outer Luminous Halo (steady on idle, brighter & wider when active) */}
      {effectiveGlow > 0 && (
        <path
          d={path}
          fill="none"
          stroke={strokeColor}
          strokeWidth={glowWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={glowOpacity}
          className={pulseClass}
          style={{
            filter: `blur(${isActive ? 3.5 : 2.2}px)`,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Main Clickable Interactive Wire */}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={18}
        className={dashAnimClass}
        style={{
          ...style,
          stroke: strokeColor,
          strokeWidth: isActive ? baseWidth + 0.6 : baseWidth,
          strokeDasharray: dashArray,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }}
      />

      {/* Bright Core Line when Active Laser / Glow */}
      {isActive && (activePattern === 'laser' || activeGlow >= 70) && (
        <path
          d={path}
          fill="none"
          stroke="#ffffff"
          strokeWidth={Math.max(0.8, baseWidth * 0.35)}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.75}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {/* Subtle Single Ambient Packet on Glowing Idle Styles */}
      {showIdleSubtlePacket && (
        <circle r={Math.max(2.6, baseWidth * 1.15)} fill={strokeColor} opacity={0.85} style={{ pointerEvents: 'none' }}>
          <animateMotion dur="3.6s" repeatCount="indefinite" path={path} />
        </circle>
      )}

      {/* High-Energy Data Packets Travelling Along Active Wires */}
      {showPackets && (
        <>
          <circle
            r={Math.max(3.8, baseWidth * 1.6)}
            fill={strokeColor}
            opacity={0.95}
            style={{ filter: 'blur(1px)', pointerEvents: 'none' }}
          >
            <animateMotion dur={packetDur} repeatCount="indefinite" path={path} />
          </circle>
          <circle r={Math.max(2.1, baseWidth * 0.85)} fill="#ffffff" opacity={0.95} style={{ pointerEvents: 'none' }}>
            <animateMotion dur={packetDur} repeatCount="indefinite" path={path} />
          </circle>
          <circle
            r={Math.max(3.2, baseWidth * 1.35)}
            fill={strokeColor}
            opacity={0.85}
            style={{ filter: 'blur(0.8px)', pointerEvents: 'none' }}
          >
            <animateMotion dur={packetDur} begin="0.55s" repeatCount="indefinite" path={path} />
          </circle>
          <circle r={Math.max(1.7, baseWidth * 0.7)} fill="#ffffff" opacity={0.9} style={{ pointerEvents: 'none' }}>
            <animateMotion dur={packetDur} begin="0.55s" repeatCount="indefinite" path={path} />
          </circle>
        </>
      )}
    </g>
  );
});
