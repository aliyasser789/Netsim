import { Handle, Position } from "@xyflow/react";

const ACCENT = "#f0c040";
const BG = "#0d1117";
const PANEL = "#161b22";

const handleStyle = {
  width: 10,
  height: 10,
  background: ACCENT,
  border: `2px solid ${BG}`,
};

export default function VddNode() {
  return (
    <div
      style={{
        width: 70,
        padding: "8px 12px",
        background: PANEL,
        border: `2px solid ${ACCENT}`,
        borderRadius: 8,
        color: ACCENT,
        fontWeight: 700,
        fontSize: 13,
        textAlign: "center",
        userSelect: "none",
        position: "relative",
        fontFamily:
          "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        boxShadow: `0 0 0 1px ${BG}, 0 4px 14px rgba(0,0,0,0.45)`,
      }}
    >
      VDD
      {/* target so wires can be drawn from transistors TO this node */}
      <Handle id="vdd-target" type="target" position={Position.Bottom} style={handleStyle} />
      {/* source so wires can be drawn FROM this node to transistors */}
      <Handle id="vdd-source" type="source" position={Position.Bottom} style={handleStyle} />
    </div>
  );
}
