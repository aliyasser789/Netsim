import React from "react";

interface InputPanelProps {
  inputs: string[];
  values: Record<string, 0 | 1>;
  onChange: (name: string, newValue: 0 | 1) => void;
}

const containerStyle: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "10px",
  padding: "12px 16px",
  backgroundColor: "#0d1117",
  borderTop: "1px solid #30363d",
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

const labelStyle: React.CSSProperties = {
  color: "#c9d1d9",
  fontSize: "13px",
  fontWeight: 600,
  marginRight: "4px",
  letterSpacing: "0.3px",
};

const baseButtonStyle: React.CSSProperties = {
  minWidth: "64px",
  padding: "8px 14px",
  border: "1px solid #30363d",
  borderRadius: "6px",
  color: "#ffffff",
  fontSize: "13px",
  fontWeight: 600,
  fontFamily: "inherit",
  cursor: "pointer",
  userSelect: "none",
  transition: "background-color 0.15s ease, transform 0.05s ease",
};

const InputPanel: React.FC<InputPanelProps> = ({ inputs, values, onChange }) => {
  if (inputs.length === 0) {
    return (
      <div style={containerStyle}>
        <span style={{ ...labelStyle, color: "#8b949e", fontWeight: 400 }}>
          No inputs
        </span>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      <span style={labelStyle}>Inputs:</span>
      {inputs.map((name) => {
        const current: 0 | 1 = values[name] === 1 ? 1 : 0;
        const isOn = current === 1;
        const buttonStyle: React.CSSProperties = {
          ...baseButtonStyle,
          backgroundColor: isOn ? "#3fb950" : "#8b949e",
        };

        return (
          <button
            key={name}
            type="button"
            style={buttonStyle}
            onClick={() => onChange(name, isOn ? 0 : 1)}
            aria-pressed={isOn}
            title={`Toggle input ${name}`}
          >
            {name}: {current}
          </button>
        );
      })}
    </div>
  );
};

export default InputPanel;
