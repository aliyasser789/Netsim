import { Handle, Position } from "@xyflow/react";

export interface JunctionNodeData {
  label: string;
}

const CIRCLE_COLOR = "#c9d1d9";

const handleStyle: React.CSSProperties = {
  width: 8,
  height: 8,
  background: CIRCLE_COLOR,
  border: "none",
  borderRadius: "50%",
};

export default function JunctionNode() {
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
          width: 20,
          height: 20,
          background: CIRCLE_COLOR,
          borderRadius: "50%",
          position: "relative",
        }}
      >
        <Handle id="top-s" type="source" position={Position.Top} style={handleStyle} />
        <Handle id="bottom-s" type="source" position={Position.Bottom} style={handleStyle} />
        <Handle id="left-s" type="source" position={Position.Left} style={handleStyle} />
        <Handle id="right-s" type="source" position={Position.Right} style={handleStyle} />
      </div>
    </div>
  );
}
