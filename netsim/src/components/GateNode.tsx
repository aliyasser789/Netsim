import React from "react";
import { Handle, Position, NodeProps } from "@xyflow/react";
import { GateType } from "../logic/types";

interface GateNodeData {
  type: GateType;
  inputs: string[];
  output: string;
}

const PURPLE = "#a371f7";
const DARK = "#161b22";

// SVG coordinate system: viewBox "0 0 90 80"
// Handle anchor points (must match React Flow handle top% on a 80px-tall node):
//   2-input gates — in-0: y=27 (≈33.33% of 80), in-1: y=53 (≈66.67% of 80)
//   NOT gate      — in-0: y=40 (50% of 80)
//   output        — y=40 (50% of 80)
function GateSymbol({ type }: { type: GateType }) {
  const s = PURPLE;
  const f = DARK;
  const sw = 2;

  switch (type) {
    // AND: flat left side, D-curve on right (cubic bezier)
    case "AND":
      return (
        <>
          <line x1={0} y1={27} x2={20} y2={27} stroke={s} strokeWidth={sw} />
          <line x1={0} y1={53} x2={20} y2={53} stroke={s} strokeWidth={sw} />
          <line x1={72} y1={40} x2={90} y2={40} stroke={s} strokeWidth={sw} />
          <path
            d="M 20,17 L 20,63 C 50,63 72,55 72,40 C 72,25 50,17 20,17 Z"
            fill={f}
            stroke={s}
            strokeWidth={sw}
          />
          <text
            x={42}
            y={44}
            textAnchor="middle"
            fill={s}
            fontSize={11}
            fontWeight="bold"
            fontFamily="monospace"
          >
            AND
          </text>
        </>
      );

    // OR: concave back (Q bezier), curved top/bottom meeting at a point (C beziers)
    case "OR":
      return (
        <>
          <line x1={0} y1={27} x2={16} y2={27} stroke={s} strokeWidth={sw} />
          <line x1={0} y1={53} x2={16} y2={53} stroke={s} strokeWidth={sw} />
          <line x1={72} y1={40} x2={90} y2={40} stroke={s} strokeWidth={sw} />
          <path
            d="M 14,17 C 30,17 62,24 72,40 C 62,56 30,63 14,63 Q 26,40 14,17 Z"
            fill={f}
            stroke={s}
            strokeWidth={sw}
          />
          <text
            x={40}
            y={44}
            textAnchor="middle"
            fill={s}
            fontSize={11}
            fontWeight="bold"
            fontFamily="monospace"
          >
            OR
          </text>
        </>
      );

    // NAND: AND body (slightly narrower) + inversion bubble at output
    case "NAND":
      return (
        <>
          <line x1={0} y1={27} x2={20} y2={27} stroke={s} strokeWidth={sw} />
          <line x1={0} y1={53} x2={20} y2={53} stroke={s} strokeWidth={sw} />
          <line x1={78} y1={40} x2={90} y2={40} stroke={s} strokeWidth={sw} />
          <path
            d="M 20,17 L 20,63 C 48,63 70,55 70,40 C 70,25 48,17 20,17 Z"
            fill={f}
            stroke={s}
            strokeWidth={sw}
          />
          <circle cx={74} cy={40} r={4} fill={f} stroke={s} strokeWidth={sw} />
          <text
            x={40}
            y={44}
            textAnchor="middle"
            fill={s}
            fontSize={9}
            fontWeight="bold"
            fontFamily="monospace"
          >
            NAND
          </text>
        </>
      );

    // NOR: OR body (slightly narrower) + inversion bubble at output
    case "NOR":
      return (
        <>
          <line x1={0} y1={27} x2={16} y2={27} stroke={s} strokeWidth={sw} />
          <line x1={0} y1={53} x2={16} y2={53} stroke={s} strokeWidth={sw} />
          <line x1={78} y1={40} x2={90} y2={40} stroke={s} strokeWidth={sw} />
          <path
            d="M 14,17 C 30,17 60,24 70,40 C 60,56 30,63 14,63 Q 26,40 14,17 Z"
            fill={f}
            stroke={s}
            strokeWidth={sw}
          />
          <circle cx={74} cy={40} r={4} fill={f} stroke={s} strokeWidth={sw} />
          <text
            x={37}
            y={44}
            textAnchor="middle"
            fill={s}
            fontSize={9}
            fontWeight="bold"
            fontFamily="monospace"
          >
            NOR
          </text>
        </>
      );

    // NOT: right-pointing triangle + inversion bubble at tip
    case "NOT":
      return (
        <>
          <line x1={0} y1={40} x2={16} y2={40} stroke={s} strokeWidth={sw} />
          <line x1={76} y1={40} x2={90} y2={40} stroke={s} strokeWidth={sw} />
          <path
            d="M 16,17 L 16,63 L 68,40 Z"
            fill={f}
            stroke={s}
            strokeWidth={sw}
          />
          <circle cx={72} cy={40} r={4} fill={f} stroke={s} strokeWidth={sw} />
          <text
            x={35}
            y={44}
            textAnchor="middle"
            fill={s}
            fontSize={9}
            fontWeight="bold"
            fontFamily="monospace"
          >
            NOT
          </text>
        </>
      );

    default:
      return null;
  }
}

const GateNode: React.FC<NodeProps> = ({ data, selected }) => {
  const { type } = data as unknown as GateNodeData;
  const isNot = type === "NOT";

  return (
    <div
      style={{
        position: "relative",
        width: 90,
        height: 80,
        userSelect: "none",
        filter: selected ? `drop-shadow(0 0 6px ${PURPLE}99)` : undefined,
      }}
    >
      <svg
        width={90}
        height={80}
        viewBox="0 0 90 80"
        style={{ display: "block", overflow: "visible" }}
      >
        <GateSymbol type={type} />
      </svg>

      {isNot ? (
        <Handle
          type="target"
          position={Position.Left}
          id="in-0"
          style={{
            top: "50%",
            background: PURPLE,
            border: "2px solid #0d1117",
            width: 8,
            height: 8,
          }}
        />
      ) : (
        <>
          <Handle
            type="target"
            position={Position.Left}
            id="in-0"
            style={{
              top: `${(1 * 100) / 3}%`,
              background: PURPLE,
              border: "2px solid #0d1117",
              width: 8,
              height: 8,
            }}
          />
          <Handle
            type="target"
            position={Position.Left}
            id="in-1"
            style={{
              top: `${(2 * 100) / 3}%`,
              background: PURPLE,
              border: "2px solid #0d1117",
              width: 8,
              height: 8,
            }}
          />
        </>
      )}

      <Handle
        type="source"
        position={Position.Right}
        id="out"
        style={{
          top: "50%",
          background: PURPLE,
          border: "2px solid #0d1117",
          width: 8,
          height: 8,
        }}
      />
    </div>
  );
};

export default GateNode;
