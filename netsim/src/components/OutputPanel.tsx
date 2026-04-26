import React from "react";

interface OutputPanelProps {
  outputs: string[];
  values: Record<string, 0 | 1>;
}

const OutputPanel: React.FC<OutputPanelProps> = ({ outputs, values }) => {
  const containerStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 16px",
    backgroundColor: "#0d1117",
    borderLeft: "1px solid #30363d",
    fontFamily:
      "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    minHeight: "48px",
  };

  const labelStyle: React.CSSProperties = {
    color: "#8b949e",
    fontSize: "12px",
    fontWeight: 600,
    letterSpacing: "0.5px",
    textTransform: "uppercase",
    marginRight: "4px",
  };

  const emptyStyle: React.CSSProperties = {
    color: "#6e7681",
    fontSize: "13px",
    fontStyle: "italic",
  };

  const badgeStyle = (value: 0 | 1): React.CSSProperties => {
    const isHigh = value === 1;
    const color = isHigh ? "#3fb950" : "#f85149";
    return {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "6px 12px",
      borderRadius: "6px",
      backgroundColor: isHigh
        ? "rgba(63, 185, 80, 0.15)"
        : "rgba(248, 81, 73, 0.15)",
      border: `1px solid ${color}`,
      color,
      fontSize: "13px",
      fontWeight: 600,
      fontFamily:
        "'SF Mono', Menlo, Monaco, Consolas, 'Courier New', monospace",
      userSelect: "none",
    };
  };

  const nameStyle: React.CSSProperties = {
    opacity: 0.9,
  };

  const equalsStyle: React.CSSProperties = {
    opacity: 0.6,
  };

  const valueStyle: React.CSSProperties = {
    fontSize: "14px",
    fontWeight: 700,
  };

  if (outputs.length === 0) {
    return (
      <div style={containerStyle}>
        <span style={labelStyle}>Outputs</span>
        <span style={emptyStyle}>No outputs</span>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      <span style={labelStyle}>Outputs</span>
      {outputs.map((name) => {
        const value = values[name] ?? 0;
        return (
          <span key={name} style={badgeStyle(value)}>
            <span style={nameStyle}>{name}</span>
            <span style={equalsStyle}>=</span>
            <span style={valueStyle}>{value}</span>
          </span>
        );
      })}
    </div>
  );
};

export default OutputPanel;
