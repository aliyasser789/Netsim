import { Handle, Position } from "@xyflow/react";
import { TransistorType } from "../logic/types";

export interface TransistorNodeData {
  type: TransistorType;
  gate?: string;
  from?: string;
  to?: string;
}

const PMOS_COLOR = "#f85149";
const NMOS_COLOR = "#58a6ff";
const BG_COLOR = "#0d1117";
const TEXT_MUTED = "#8b949e";

// SVG geometry — terminal positions match handle positions exactly:
//   top-center  (40, 0)   → FROM (drain)
//   left-center (0,  60)  → GATE
//   bot-center  (40, 120) → TO   (source)
const BODY_X = 56;       // semiconductor body/channel bar
const GATE_ELEC_X = 48;  // gate electrode (gap to body = oxide)
const DRAIN_Y = 32;      // drain tap y on body bar
const SOURCE_Y = 88;     // source tap y on body bar
const MID_Y = 60;        // vertical centre (gate wire height)
const BUBBLE_R = 5;      // PMOS inversion bubble radius
const BUBBLE_CX = 38;    // PMOS bubble centre x

export default function TransistorNode({ data }: { data: TransistorNodeData }) {
  const isPMOS = data.type === "PMOS";
  const accent = isPMOS ? PMOS_COLOR : NMOS_COLOR;

  const handleStyle: React.CSSProperties = {
    width: 8,
    height: 8,
    background: accent,
    border: `2px solid ${BG_COLOR}`,
  };

  return (
    <div
      style={{
        width: 80,
        height: 120,
        position: "relative",
        background: "transparent",
        userSelect: "none",
      }}
    >
      {/* FROM (drain) — top */}
      <Handle id="from-t" type="target" position={Position.Top} style={handleStyle} />
      <Handle id="from-s" type="source" position={Position.Top} style={handleStyle} />

      {/* GATE — left */}
      <Handle id="gate-t" type="target" position={Position.Left} style={handleStyle} />
      <Handle id="gate-s" type="source" position={Position.Left} style={handleStyle} />

      {/* TO (source) — bottom */}
      <Handle id="to-t" type="target" position={Position.Bottom} style={handleStyle} />
      <Handle id="to-s" type="source" position={Position.Bottom} style={handleStyle} />

      <svg
        viewBox="0 0 80 120"
        width={80}
        height={120}
        style={{ position: "absolute", top: 0, left: 0, overflow: "visible" }}
      >
        {/* Subtle node background */}
        <rect
          x={0.5} y={0.5} width={79} height={119} rx={6}
          fill="#161b22"
          stroke={accent} strokeWidth={0.5} strokeOpacity={0.35}
        />

        {/* ── Semiconductor body (channel) vertical bar ── */}
        <line
          x1={BODY_X} y1={DRAIN_Y}
          x2={BODY_X} y2={SOURCE_Y}
          stroke={accent} strokeWidth={2}
        />

        {/* ── Gate electrode (parallel to body; gap = gate oxide) ── */}
        <line
          x1={GATE_ELEC_X} y1={40}
          x2={GATE_ELEC_X} y2={80}
          stroke={accent} strokeWidth={2}
        />

        {/* ── Drain (FROM) wire: top handle → drain tap ── */}
        <polyline
          points={`40,0 40,${DRAIN_Y} ${BODY_X},${DRAIN_Y}`}
          fill="none" stroke={accent} strokeWidth={1.5}
        />

        {/* ── Source (TO) wire: source tap → bottom handle ── */}
        <polyline
          points={`${BODY_X},${SOURCE_Y} 40,${SOURCE_Y} 40,120`}
          fill="none" stroke={accent} strokeWidth={1.5}
        />

        {/* ── Gate wire ── */}
        {isPMOS ? (
          /* PMOS: wire → inversion bubble → gate electrode */
          <>
            <line
              x1={0} y1={MID_Y}
              x2={BUBBLE_CX - BUBBLE_R} y2={MID_Y}
              stroke={accent} strokeWidth={1.5}
            />
            <circle
              cx={BUBBLE_CX} cy={MID_Y} r={BUBBLE_R}
              fill="none" stroke={accent} strokeWidth={1.5}
            />
            <line
              x1={BUBBLE_CX + BUBBLE_R} y1={MID_Y}
              x2={GATE_ELEC_X} y2={MID_Y}
              stroke={accent} strokeWidth={1.5}
            />
          </>
        ) : (
          /* NMOS: straight wire to gate electrode */
          <line
            x1={0} y1={MID_Y}
            x2={GATE_ELEC_X} y2={MID_Y}
            stroke={accent} strokeWidth={1.5}
          />
        )}

        {/* ── Arrow on source tap (indicates channel polarity) ── */}
        {isPMOS ? (
          /* PMOS: points LEFT — current flows outward from body */
          <polygon points="50,84 50,92 42,88" fill={accent} />
        ) : (
          /* NMOS: points RIGHT — current flows inward toward body */
          <polygon points="44,84 44,92 52,88" fill={accent} />
        )}

        {/* ── Type label (PMOS / NMOS) ── */}
        <text
          x={68} y={26}
          fill={accent} fontSize={8} fontWeight="700"
          fontFamily="ui-monospace, monospace"
          textAnchor="middle"
        >
          {data.type}
        </text>

        {/* ── Terminal labels ── */}
        <text
          x={44} y={14}
          fill={TEXT_MUTED} fontSize={7}
          fontFamily="ui-sans-serif, sans-serif"
          textAnchor="start"
        >
          {data.from ?? "F"}
        </text>
        <text
          x={44} y={114}
          fill={TEXT_MUTED} fontSize={7}
          fontFamily="ui-sans-serif, sans-serif"
          textAnchor="start"
        >
          {data.to ?? "T"}
        </text>
        <text
          x={2} y={MID_Y - 7}
          fill={TEXT_MUTED} fontSize={7}
          fontFamily="ui-sans-serif, sans-serif"
          textAnchor="start"
        >
          {data.gate ?? "G"}
        </text>
      </svg>
    </div>
  );
}
