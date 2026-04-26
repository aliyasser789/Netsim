import React from "react";

interface ToggleSwitchProps {
  mode: "simulator" | "parser";
  onChange: (mode: "simulator" | "parser") => void;
}

const containerStyle: React.CSSProperties = {
  position: "fixed",
  top: 16,
  right: 16,
  display: "inline-flex",
  alignItems: "center",
  padding: 4,
  background: "#161b22",
  border: "1px solid #30363d",
  borderRadius: 999,
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  fontSize: 13,
  userSelect: "none",
  zIndex: 1000,
  boxShadow: "0 2px 8px rgba(0, 0, 0, 0.35)",
};

const baseOptionStyle: React.CSSProperties = {
  border: "none",
  outline: "none",
  background: "transparent",
  color: "#8b949e",
  padding: "6px 14px",
  borderRadius: 999,
  cursor: "pointer",
  fontWeight: 500,
  transition: "background 120ms ease, color 120ms ease",
};

const activeOptionStyle: React.CSSProperties = {
  ...baseOptionStyle,
  background: "#30363d",
  color: "#ffffff",
  fontWeight: 600,
};

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ mode, onChange }) => {
  const isSimulator = mode === "simulator";

  return (
    <div style={containerStyle} role="tablist" aria-label="Mode">
      <button
        type="button"
        role="tab"
        aria-selected={isSimulator}
        onClick={() => onChange("simulator")}
        style={isSimulator ? activeOptionStyle : baseOptionStyle}
      >
        Simulator
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={!isSimulator}
        onClick={() => onChange("parser")}
        style={!isSimulator ? activeOptionStyle : baseOptionStyle}
      >
        Netlist Parser
      </button>
    </div>
  );
};

export default ToggleSwitch;
