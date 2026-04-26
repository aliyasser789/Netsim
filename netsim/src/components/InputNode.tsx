import { Handle, Position } from "@xyflow/react";

export interface InputNodeData {
  signalName: string;
}

const ACCENT = "#3fb950";
const BG = "#0d1117";
const PANEL = "#161b22";

const handleStyle = {
  width: 10,
  height: 10,
  background: ACCENT,
  border: `2px solid ${BG}`,
};

export default function InputNode({ data }: { data: InputNodeData }) {
  return (
    <div
      style={{
        background: 'transparent',
        border: 'none',
        boxShadow: 'none',
        padding: 0,
        margin: 0,
      }}
    >
    <div
      style={{
        width: 72,
        padding: "8px 10px",
        background: PANEL,
        border: `2px solid ${ACCENT}`,
        borderRadius: 8,
        color: ACCENT,
        fontWeight: 700,
        fontSize: 18,
        textAlign: "center",
        userSelect: "none",
        position: "relative",
        fontFamily: "ui-monospace, Consolas, monospace",
        boxShadow: `0 0 0 1px ${BG}, 0 4px 14px rgba(0,0,0,0.45)`,
      }}
    >
      {data.signalName}
      <div
        style={{
          fontSize: 8,
          color: "#8b949e",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          fontWeight: 600,
          letterSpacing: 0.5,
          textTransform: "uppercase",
          marginTop: 2,
        }}
      >
        input
      </div>
      <Handle id="signal-out-s" type="source" position={Position.Right} style={handleStyle} />
      <Handle id="signal-out-t" type="target" position={Position.Right} style={handleStyle} />
    </div>
    </div>
  );
}
