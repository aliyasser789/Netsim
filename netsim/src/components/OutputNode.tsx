import { Handle, Position } from "@xyflow/react";

export interface OutputNodeData {
  signalName: string;
}

const ACCENT = "#f0a040";
const BG = "#0d1117";
const PANEL = "#161b22";

const handleStyle = {
  width: 10,
  height: 10,
  background: ACCENT,
  border: `2px solid ${BG}`,
};

export default function OutputNode({ data }: { data: OutputNodeData }) {
  return (
    <div
      style={{
        background: "transparent",
        border: "none",
        boxShadow: "none",
        padding: 0,
        margin: 0,
      }}
    >
      <div
        style={{
          width: 80,
          height: 80,
          borderRadius: "50%",
          background: PANEL,
          border: `2px solid ${ACCENT}`,
          color: ACCENT,
          fontWeight: 700,
          fontSize: 18,
          textAlign: "center",
          userSelect: "none",
          position: "relative",
          fontFamily: "ui-monospace, Consolas, monospace",
          boxShadow: `0 0 0 1px ${BG}, 0 4px 14px rgba(0,0,0,0.45)`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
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
          output
        </div>
        <Handle
          id="signal-in"
          type="target"
          position={Position.Left}
          style={handleStyle}
        />
      </div>
    </div>
  );
}
