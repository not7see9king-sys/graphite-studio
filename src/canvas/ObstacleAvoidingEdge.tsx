import { memo } from 'react';
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import { pointsToRoundedSvgPath, type Point } from '@/engine/edgeRouter';
import type { RibbonArch, RibbonMarker } from '@/theme/premiumVault';
import type { StudioStyleTokens } from '@/theme/styleEngine';
import { getPortSigil } from './proseNodeMeta';

/**
 * Converts an obstacle-avoiding polyline into a jagged lightning/conduit SVG path
 * while keeping the exact start/end port anchors and routed waypoints intact.
 */
export function pointsToJaggedSvgPath(
  pts: Point[],
  amplitude = 6.5,
  segmentLen = 22
): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;

  const out: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  let sign = 1;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < segmentLen * 1.4) {
      out.push(`L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
      continue;
    }
    const nx = -dy / dist;
    const ny = dx / dist;
    const steps = Math.max(2, Math.floor(dist / segmentLen));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      // Taper amplitude near endpoints so port attachments stay crisp and straight
      const edgeFade = s === 1 || s === steps - 1 ? 0.55 : 1;
      const off = sign * amplitude * edgeFade;
      sign = -sign;
      const px = a.x + dx * t + nx * off;
      const py = a.y + dy * t + ny * off;
      out.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
    }
    out.push(`L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
  }

  return out.join(' ');
}

/**
 * Computes the true arc-length midpoint of a routed polyline for crisp sigil pill placement.
 */
export function getPolylineMidpoint(pts: Point[]): Point {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segLens: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segLens.push(l);
    total += l;
  }
  if (total <= 0) return pts[0];
  let target = total / 2;
  for (let i = 0; i < segLens.length; i++) {
    if (target <= segLens[i] || i === segLens.length - 1) {
      const ratio = segLens[i] > 0 ? target / segLens[i] : 0;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * ratio,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * ratio,
      };
    }
    target -= segLens[i];
  }
  return pts[Math.floor(pts.length / 2)];
}

const PORT_SIGIL_LABELS: Record<string, string> = {
  CANON: 'CANON',
  VOICE: 'VOICE',
  NEGATIVE: 'ANTI-SLOP',
  BEAT: 'BEAT',
  PROSE: 'PROSE',
  CODE: 'CODE',
  AUDIT: 'AUDIT',
  PAYLOAD: 'PAYLOAD',
  NOTE: 'NOTE',
};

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
  const portType = smartData?.portType;
  const ws = smartData?.wireStyle;
  const isActive = Boolean(smartData?.isActive);
  const isHovered = Boolean(smartData?.isHovered);
  const boosted = isActive || isHovered;
  const strokeColor = String(style?.stroke || '#38bdf8');
  const baseWidth = ws?.wireWidthPx ?? Number(style?.strokeWidth ?? 2.2);
  const w = boosted ? baseWidth + 0.65 : baseWidth;
  const idleGlow = ws?.wireIdleGlow ?? 28;
  const activeGlow = ws?.wireActiveGlow ?? 68;
  const idlePattern = ws?.wireIdlePattern ?? 'solid';
  const activePattern = ws?.wireActivePattern ?? 'packets';
  const speed = ws?.packetSpeed ?? 'normal';
  const arch: RibbonArch = ws?.ribbonArch ?? 'ribbon-flat';
  const marker: RibbonMarker = ws?.ribbonMarker ?? 'circle';
  const alwaysAnimate = Boolean(ws?.alwaysAnimateWires);

  // Port-driven signature Grimoire Deep connectors (razor-sharp pure SVG, zero CSS blur!).
  // Only exotic specialty ribbons (prismatic-band, chromatic-split, dot-beads, calligraphic-ribbon)
  // override the per-port silhouette; standard/legacy styles inherit the crisp semantic wires.
  const isExoticArch =
    arch === 'prismatic-band' ||
    arch === 'chromatic-split' ||
    arch === 'dot-beads' ||
    arch === 'calligraphic-ribbon';
  const useSemanticWire = !isExoticArch;
  const isJaggedConduit =
    arch === 'zigzag-bolt' ||
    (useSemanticWire && (portType === 'NEGATIVE' || portType === 'AUDIT'));
  const isBraidedChain = useSemanticWire && portType === 'BEAT';
  const isCrystalRail = useSemanticWire && (portType === 'CANON' || portType === 'CODE');
  const isEnchantRibbon = useSemanticWire && (portType === 'PROSE' || portType === 'VOICE');
  const isSignalStitch = useSemanticWire && (portType === 'PAYLOAD' || portType === 'NOTE');

  let pts: Point[] | null = null;
  if (smartData?.routedPoints && smartData.routedPoints.length >= 2) {
    pts = smartData.routedPoints.map((p) => ({ ...p }));
    pts[0] = { x: sourceX, y: sourceY };
    pts[pts.length - 1] = { x: targetX, y: targetY };
  }

  let path = smartData?.routedPath;
  let labelX = (sourceX + targetX) / 2;
  let labelY = (sourceY + targetY) / 2;

  if (pts) {
    path = isJaggedConduit
      ? pointsToJaggedSvgPath(pts, boosted ? 8 : 6.2, 24)
      : pointsToRoundedSvgPath(pts);
    const mid = getPolylineMidpoint(pts);
    labelX = mid.x;
    labelY = mid.y;
  } else if (isJaggedConduit) {
    const midX = (sourceX + targetX) / 2;
    const synthPts: Point[] = [
      { x: sourceX, y: sourceY },
      { x: midX, y: sourceY },
      { x: midX, y: targetY },
      { x: targetX, y: targetY },
    ];
    path = pointsToJaggedSvgPath(synthPts, boosted ? 8 : 6.2, 24);
    const mid = getPolylineMidpoint(synthPts);
    labelX = mid.x;
    labelY = mid.y;
  }

  if (!path) {
    const [fallbackPath, fx, fy] = getSmoothStepPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      borderRadius: 12,
    });
    path = fallbackPath;
    labelX = fx;
    labelY = fy;
  }

  const effectiveGlow = boosted
    ? Math.max(activeGlow, idleGlow + 34, 65)
    : Math.max(idleGlow, isJaggedConduit ? 48 : isBraidedChain || isCrystalRail || isEnchantRibbon ? 34 : 20);
  const auraOpacity = Math.min(0.42, (effectiveGlow / 100) * (boosted ? 0.42 : 0.24));
  const glowWidth = w + (boosted ? 7.2 : 5.6);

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

      {/* Crisp Zero-Blur Vector Outer Halo (pure SVG stroke - never triggers WebKitGTK bitmap blur) */}
      {(effectiveGlow > 0 || arch === 'plasma-core') && (
        <path
          d={path}
          fill="none"
          stroke={mainStroke}
          strokeWidth={isJaggedConduit ? glowWidth + 1.4 : glowWidth}
          strokeLinecap="round"
          strokeLinejoin={isJaggedConduit ? 'miter' : 'round'}
          opacity={auraOpacity}
          className={isJaggedConduit ? 'gr-edge-jagged-pulse' : pulseClass}
          style={{ pointerEvents: 'none' }}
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
        className={useSemanticWire ? '' : dashAnimClass}
        style={{
          ...style,
          stroke: mainStroke,
          strokeWidth:
            arch === 'dot-beads'
              ? 1.1
              : isBraidedChain
              ? w + 0.8
              : w,
          strokeDasharray:
            arch === 'dot-beads'
              ? undefined
              : useSemanticWire
              ? undefined
              : dashArray,
          strokeLinecap: 'round',
          strokeLinejoin: isJaggedConduit ? 'miter' : 'round',
          opacity: arch === 'dot-beads' ? 0.35 : 1,
        }}
      />

      {/* Signature Semantic Port Inner Cores (Jagged Bolt, Braided Gold Chain, Crystal Rail, Enchantment Ribbon) */}
      {isJaggedConduit && (
        <path
          d={path}
          fill="none"
          stroke={portType === 'AUDIT' ? '#fed7aa' : '#fecdd3'}
          strokeWidth={Math.max(1.4, w * 0.58)}
          strokeDasharray="8 11"
          strokeLinejoin="miter"
          className="gr-edge-dash-fast"
          opacity={boosted ? 0.98 : 0.86}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {isBraidedChain && (
        <path
          d={path}
          fill="none"
          stroke="#fde68a"
          strokeWidth={Math.max(1.6, w * 0.65)}
          strokeDasharray="6 10"
          strokeLinecap="round"
          className={boosted ? 'gr-edge-dash-fast' : 'gr-edge-dash-slow'}
          opacity={boosted ? 0.98 : 0.9}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {isCrystalRail && (
        <path
          d={path}
          fill="none"
          stroke={portType === 'CODE' ? '#99f6e4' : '#a7f3d0'}
          strokeWidth={Math.max(1.8, w * 0.74)}
          strokeDasharray="3 11"
          strokeLinecap="round"
          className={boosted ? 'gr-edge-dash-fast' : 'gr-edge-dash-normal'}
          opacity={boosted ? 0.98 : 0.9}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {isEnchantRibbon && (
        <path
          d={path}
          fill="none"
          stroke={portType === 'VOICE' ? '#e9d5ff' : '#bae6fd'}
          strokeWidth={Math.max(1.5, w * 0.62)}
          strokeDasharray="10 8"
          strokeLinecap="round"
          className={boosted ? 'gr-edge-dash-fast' : 'gr-edge-dash-normal'}
          opacity={boosted ? 0.96 : 0.86}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {isSignalStitch && (
        <path
          d={path}
          fill="none"
          stroke="#f8fafc"
          strokeWidth={Math.max(1.2, w * 0.48)}
          strokeDasharray="4 9"
          strokeLinecap="round"
          className={boosted ? 'gr-edge-dash-fast' : 'gr-edge-dash-slow'}
          opacity={0.78}
          style={{ pointerEvents: 'none' }}
        />
      )}

      {/* Exotic Specialty Ribbon Overlays */}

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

      {/* Midpoint Runic Port Sigil Pill (crisp on both dark and light themes) */}
      {portType && PORT_SIGIL_LABELS[portType] && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'none',
              borderColor: strokeColor,
              color: strokeColor,
            }}
            className={`gr-edge-sigil-pill ${boosted ? 'gr-edge-sigil-pill-boosted' : ''}`}
          >
            {getPortSigil(portType)} {PORT_SIGIL_LABELS[portType]}
          </div>
        </EdgeLabelRenderer>
      )}
    </g>
  );
});
