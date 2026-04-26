import { Handle, Position } from "@xyflow/react";

export interface JunctionNodeData {
  label: string;
}

const ACCENT = "#e6edf3";
const BG = "#0d1117";

const handleStyle = {
  width: 10,
  height: 10,
  background: ACCENT,
  border: `2px solid ${BG}`,
};

export default function JunctionNode({ data }: { data: JunctionNodeData }) {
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
          width: 50,
          height: 50,
          background: BG,
          border: `2px solid ${ACCENT}`,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: ACCENT,
          fontSize: 12,
          fontWeight: 700,
          userSelect: "none",
          position: "relative",
          fontFamily: "ui-monospace, Consolas, monospace",
        }}
      >
        {data.label}

        {/* Top — source + target stacked */}
        <Handle id="top-s" type="source" position={Position.Top} style={handleStyle} />
        <Handle id="top-t" type="target" position={Position.Top} style={handleStyle} />

        {/* Bottom */}
        <Handle id="bottom-s" type="source" position={Position.Bottom} style={handleStyle} />
        <Handle id="bottom-t" type="target" position={Position.Bottom} style={handleStyle} />

        {/* Left */}
        <Handle id="left-s" type="source" position={Position.Left} style={handleStyle} />
        <Handle id="left-t" type="target" position={Position.Left} style={handleStyle} />

        {/* Right */}
        <Handle id="right-s" type="source" position={Position.Right} style={handleStyle} />
        <Handle id="right-t" type="target" position={Position.Right} style={handleStyle} />
      </div>
    </div>
  );
}
