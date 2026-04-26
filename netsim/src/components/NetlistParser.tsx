import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  Edge,
  EdgeChange,
  Node,
  NodeChange,
  NodeTypes,
  applyEdgeChanges,
  applyNodeChanges,
} from "@xyflow/react";
// @ts-ignore
import "@xyflow/react/dist/style.css";

import { parseNetlist } from "../logic/parser";
import { simulateCircuit } from "../logic/simulator";
import { Circuit, CircuitComponent, Gate, Transistor } from "../logic/types";
import TransistorNode from "./TransistorNode";
import GateNode from "./GateNode";
import InputNode from "./InputNode";
import OutputNode from "./OutputNode";
import VddNode from "./VddNode";
import GndNode from "./GndNode";
import InputPanel from "./InputPanel";
import OutputPanel from "./OutputPanel";

const nodeTypes: NodeTypes = {
  transistor: TransistorNode as unknown as NodeTypes[string],
  gate: GateNode as unknown as NodeTypes[string],
  input: InputNode as unknown as NodeTypes[string],
  output: OutputNode as unknown as NodeTypes[string],
  vdd: VddNode as unknown as NodeTypes[string],
  gnd: GndNode as unknown as NodeTypes[string],
};

const SAMPLE_NETLIST = `# NOR gate (transistor level)
WIRE X
PMOS A VDD X
PMOS B X F
NMOS A F GND
NMOS B F GND`;

function isTransistor(c: CircuitComponent): c is Transistor {
  return c.type === "PMOS" || c.type === "NMOS";
}

function fixOutputs(circuit: Circuit): Circuit {
  const wireSet = new Set(circuit.internalWires);
  return {
    ...circuit,
    outputs: circuit.outputs.filter((o) => o !== "VDD" && o !== "GND" && !wireSet.has(o)),
    inputs: circuit.inputs.filter((i) => !wireSet.has(i)),
  };
}

interface LayoutResult {
  nodes: Node[];
  edges: Edge[];
}

const EDGE_STYLE = { stroke: "#58a6ff", strokeWidth: 1.5 };
const EDGE_OUT_STYLE = { stroke: "#f0a040", strokeWidth: 1.5 };
const EDGE_VDD_STYLE = { stroke: "#f0c040", strokeWidth: 1.5 };
const EDGE_GND_STYLE = { stroke: "#8b949e", strokeWidth: 1.5 };
const LABEL_STYLE = { fill: "#c9d1d9", fontSize: 10 };
const LABEL_BG = { fill: "#161b22" };
const LABEL_PAD: [number, number] = [4, 2];

function buildTransistorLayout(circuit: Circuit): LayoutResult {
  const flowNodes: Node[] = [];
  const flowEdges: Edge[] = [];
  let edgeCounter = 0;

  const transistors = circuit.components.filter(isTransistor) as Transistor[];
  const pmosTransistors = transistors.filter((t) => t.type === "PMOS");
  const nmosTransistors = transistors.filter((t) => t.type === "NMOS");

  const wireSet = new Set(circuit.internalWires);
  const inputs = circuit.inputs.filter((n) => n !== "VDD" && n !== "GND");
  const outputs = circuit.outputs.filter((n) => n !== "VDD" && n !== "GND" && !wireSet.has(n));
  const outputSet = new Set(outputs);

  const H_SPACING = 160;
  const PMOS_Y = 160;
  const NMOS_Y = 360;
  const VDD_Y = 40;
  const GND_Y = 540;
  const INPUT_X = 50;

  const maxCount = Math.max(pmosTransistors.length, nmosTransistors.length, 1);
  const START_X = 220;
  const totalWidth = maxCount * H_SPACING - H_SPACING + 80; // last transistor right edge
  const centerX = START_X + (totalWidth - 80) / 2;
  const outputX = START_X + totalWidth + 120;
  const outputCenterY = (PMOS_Y + NMOS_Y) / 2;

  // PMOS transistors
  pmosTransistors.forEach((t, i) => {
    flowNodes.push({
      id: t.id,
      type: "transistor",
      position: { x: START_X + i * H_SPACING, y: PMOS_Y },
      data: { type: t.type, gate: t.gate, from: t.from, to: t.to },
    });
  });

  // NMOS transistors
  nmosTransistors.forEach((t, i) => {
    flowNodes.push({
      id: t.id,
      type: "transistor",
      position: { x: START_X + i * H_SPACING, y: NMOS_Y },
      data: { type: t.type, gate: t.gate, from: t.from, to: t.to },
    });
  });

  // VddNode
  flowNodes.push({
    id: "vdd-node",
    type: "vdd",
    position: { x: centerX, y: VDD_Y },
    data: {},
  });

  // GndNode
  flowNodes.push({
    id: "gnd-node",
    type: "gnd",
    position: { x: centerX, y: GND_Y },
    data: {},
  });

  // InputNodes
  inputs.forEach((name, i) => {
    flowNodes.push({
      id: `input-${name}`,
      type: "input",
      position: { x: INPUT_X, y: PMOS_Y + i * 110 },
      data: { signalName: name },
    });
  });

  // OutputNodes
  outputs.forEach((name, i) => {
    flowNodes.push({
      id: `output-${name}`,
      type: "output",
      position: { x: outputX, y: outputCenterY + i * 120 - (outputs.length - 1) * 60 },
      data: { signalName: name },
    });
  });

  // Build internal node maps
  const internalToSources = new Map<string, Transistor[]>();
  const internalFromTargets = new Map<string, Transistor[]>();

  for (const t of transistors) {
    const toIsInternal = (t.to !== "VDD" && t.to !== "GND" && !outputSet.has(t.to) && t.to !== "") || wireSet.has(t.to);
    const fromIsInternal = (t.from !== "VDD" && t.from !== "GND" && !outputSet.has(t.from) && t.from !== "") || wireSet.has(t.from);

    if (toIsInternal) {
      if (!internalToSources.has(t.to)) internalToSources.set(t.to, []);
      internalToSources.get(t.to)!.push(t);
    }
    if (fromIsInternal) {
      if (!internalFromTargets.has(t.from)) internalFromTargets.set(t.from, []);
      internalFromTargets.get(t.from)!.push(t);
    }
  }

  // Draw edges for each transistor
  for (const t of transistors) {
    // Gate edges
    if (wireSet.has(t.gate)) {
      // Internal wire: source is the transistor(s) whose `to` = t.gate
      const sources = internalToSources.get(t.gate) ?? [];
      for (const src of sources) {
        flowEdges.push({
          id: `e-${edgeCounter++}`,
          source: src.id,
          sourceHandle: "to-s",
          target: t.id,
          targetHandle: "gate-t",
          label: t.gate,
          style: EDGE_STYLE,
          labelStyle: LABEL_STYLE,
          labelBgStyle: LABEL_BG,
          labelBgPadding: LABEL_PAD,
        });
      }
    } else if (inputs.includes(t.gate)) {
      flowEdges.push({
        id: `e-${edgeCounter++}`,
        source: `input-${t.gate}`,
        sourceHandle: "signal-out-s",
        target: t.id,
        targetHandle: "gate-t",
        label: t.gate,
        style: EDGE_STYLE,
        labelStyle: LABEL_STYLE,
        labelBgStyle: LABEL_BG,
        labelBgPadding: LABEL_PAD,
      });
    }

    // from=VDD → VddNode source to transistor from-t
    if (t.from === "VDD") {
      flowEdges.push({
        id: `e-${edgeCounter++}`,
        source: "vdd-node",
        sourceHandle: "vdd-source",
        target: t.id,
        targetHandle: "from-t",
        style: EDGE_VDD_STYLE,
        labelStyle: LABEL_STYLE,
        labelBgStyle: LABEL_BG,
        labelBgPadding: LABEL_PAD,
      });
    }

    // from=output → OutputNode (transistor from-s → output signal-in)
    if (outputSet.has(t.from)) {
      flowEdges.push({
        id: `e-${edgeCounter++}`,
        source: t.id,
        sourceHandle: "from-s",
        target: `output-${t.from}`,
        targetHandle: "signal-in",
        label: t.from,
        style: EDGE_OUT_STYLE,
        labelStyle: LABEL_STYLE,
        labelBgStyle: LABEL_BG,
        labelBgPadding: LABEL_PAD,
      });
    }

    // to=GND → transistor to-s → GndNode gnd-target
    if (t.to === "GND") {
      flowEdges.push({
        id: `e-${edgeCounter++}`,
        source: t.id,
        sourceHandle: "to-s",
        target: "gnd-node",
        targetHandle: "gnd-target",
        style: EDGE_GND_STYLE,
        labelStyle: LABEL_STYLE,
        labelBgStyle: LABEL_BG,
        labelBgPadding: LABEL_PAD,
      });
    }

    // to=output → transistor to-s → OutputNode signal-in
    if (outputSet.has(t.to)) {
      flowEdges.push({
        id: `e-${edgeCounter++}`,
        source: t.id,
        sourceHandle: "to-s",
        target: `output-${t.to}`,
        targetHandle: "signal-in",
        label: t.to,
        style: EDGE_OUT_STYLE,
        labelStyle: LABEL_STYLE,
        labelBgStyle: LABEL_BG,
        labelBgPadding: LABEL_PAD,
      });
    }
  }

  // Internal node wiring: transistor A `to-s` → transistor B `from-t`
  const internalNodes = Array.from(
    new Set([
      ...Array.from(internalToSources.keys()),
      ...Array.from(internalFromTargets.keys()),
    ])
  );
  for (const nodeName of internalNodes) {
    const sources = internalToSources.get(nodeName) ?? [];
    const targets = internalFromTargets.get(nodeName) ?? [];
    for (const src of sources) {
      for (const tgt of targets) {
        flowEdges.push({
          id: `e-${edgeCounter++}`,
          source: src.id,
          sourceHandle: "to-s",
          target: tgt.id,
          targetHandle: "from-t",
          label: nodeName,
          style: EDGE_STYLE,
          labelStyle: LABEL_STYLE,
          labelBgStyle: LABEL_BG,
          labelBgPadding: LABEL_PAD,
        });
      }
    }
  }

  return { nodes: flowNodes, edges: flowEdges };
}

function buildLayout(circuit: Circuit): LayoutResult {
  const allTransistors =
    circuit.components.length > 0 && circuit.components.every(isTransistor);
  if (allTransistors) {
    return buildTransistorLayout(circuit);
  }

  const flowNodes: Node[] = [];
  const flowEdges: Edge[] = [];
  let edgeCounter = 0;

  // Input nodes
  circuit.inputs
    .filter((name) => name !== "VDD" && name !== "GND")
    .forEach((name, i) => {
      flowNodes.push({
        id: `input-${name}`,
        type: "input",
        position: { x: 50, y: 100 + i * 120 },
        data: { signalName: name },
      });
    });

  // Gate / transistor nodes
  circuit.components.forEach((c, i) => {
    if (isTransistor(c)) {
      flowNodes.push({
        id: c.id,
        type: "transistor",
        position: { x: 350, y: 100 + i * 150 },
        data: { type: c.type, gate: c.gate, from: c.from, to: c.to },
      });
    } else {
      flowNodes.push({
        id: c.id,
        type: "gate",
        position: { x: 350, y: 100 + i * 150 },
        data: {
          type: c.type,
          inputs: (c as Gate).inputs,
          output: (c as Gate).output,
        },
      });
    }
  });

  // Output nodes
  circuit.outputs
    .filter((name) => name !== "VDD" && name !== "GND")
    .forEach((name, i) => {
      flowNodes.push({
        id: `output-${name}`,
        type: "output",
        position: { x: 650, y: 100 + i * 120 },
        data: { signalName: name },
      });
    });

  const signalSourceId = new Map<string, string>();
  for (const c of circuit.components) {
    if (isTransistor(c)) {
      if (c.to !== "VDD" && c.to !== "GND") {
        signalSourceId.set(c.to, c.id);
      }
    } else {
      signalSourceId.set((c as Gate).output, c.id);
    }
  }

  for (const c of circuit.components) {
    if (isTransistor(c)) {
      if (c.gate !== "VDD" && c.gate !== "GND") {
        if (circuit.inputs.includes(c.gate)) {
          flowEdges.push({
            id: `e-${edgeCounter++}`,
            source: `input-${c.gate}`,
            sourceHandle: "signal-out-s",
            target: c.id,
            targetHandle: "gate-t",
            label: c.gate,
            style: EDGE_STYLE,
            labelStyle: LABEL_STYLE,
            labelBgStyle: LABEL_BG,
            labelBgPadding: LABEL_PAD,
          });
        } else if (signalSourceId.has(c.gate)) {
          flowEdges.push({
            id: `e-${edgeCounter++}`,
            source: signalSourceId.get(c.gate)!,
            sourceHandle: "out",
            target: c.id,
            targetHandle: "gate-t",
            label: c.gate,
            style: EDGE_STYLE,
            labelStyle: LABEL_STYLE,
            labelBgStyle: LABEL_BG,
            labelBgPadding: LABEL_PAD,
          });
        }
      }
    } else {
      const g = c as Gate;

      g.inputs.forEach((inputName, idx) => {
        if (circuit.inputs.includes(inputName)) {
          flowEdges.push({
            id: `e-${edgeCounter++}`,
            source: `input-${inputName}`,
            sourceHandle: "signal-out-s",
            target: g.id,
            targetHandle: `in-${idx}`,
            label: inputName,
            style: EDGE_STYLE,
            labelStyle: LABEL_STYLE,
            labelBgStyle: LABEL_BG,
            labelBgPadding: LABEL_PAD,
          });
        } else if (signalSourceId.has(inputName)) {
          flowEdges.push({
            id: `e-${edgeCounter++}`,
            source: signalSourceId.get(inputName)!,
            sourceHandle: "out",
            target: g.id,
            targetHandle: `in-${idx}`,
            label: inputName,
            style: EDGE_STYLE,
            labelStyle: LABEL_STYLE,
            labelBgStyle: LABEL_BG,
            labelBgPadding: LABEL_PAD,
          });
        }
      });

      if (circuit.outputs.includes(g.output)) {
        flowEdges.push({
          id: `e-${edgeCounter++}`,
          source: g.id,
          sourceHandle: "out",
          target: `output-${g.output}`,
          targetHandle: "signal-in",
          label: g.output,
          style: EDGE_OUT_STYLE,
          labelStyle: LABEL_STYLE,
          labelBgStyle: LABEL_BG,
          labelBgPadding: LABEL_PAD,
        });
      }
    }
  }

  return { nodes: flowNodes, edges: flowEdges };
}

const containerStyle: React.CSSProperties = {
  display: "flex",
  width: "100%",
  height: "100vh",
  backgroundColor: "#0d1117",
  color: "#c9d1d9",
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  boxSizing: "border-box",
};

const leftPanelStyle: React.CSSProperties = {
  width: 400,
  display: "flex",
  flexDirection: "column",
  borderRight: "1px solid #30363d",
  padding: 16,
  gap: 12,
  boxSizing: "border-box",
};

const leftHeaderStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  color: "#8b949e",
  textTransform: "uppercase",
  letterSpacing: 0.5,
};

const textareaStyle: React.CSSProperties = {
  flex: 1,
  resize: "none",
  background: "#161b22",
  color: "#e6edf3",
  border: "1px solid #30363d",
  borderRadius: 6,
  padding: 12,
  fontFamily:
    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  fontSize: 13,
  lineHeight: 1.5,
  outline: "none",
};

const buttonStyle: React.CSSProperties = {
  padding: "10px 14px",
  background: "#238636",
  color: "#ffffff",
  border: "1px solid #2ea043",
  borderRadius: 6,
  fontSize: 14,
  fontWeight: 600,
  cursor: "pointer",
  fontFamily: "inherit",
};

const errorStyle: React.CSSProperties = {
  padding: "8px 12px",
  border: "1px solid #f85149",
  background: "rgba(248,81,73,0.1)",
  color: "#f85149",
  borderRadius: 6,
  fontSize: 12,
  fontFamily:
    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
};

const rightPanelStyle: React.CSSProperties = {
  flex: 1,
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
};

const canvasStyle: React.CSSProperties = {
  flex: 1,
  position: "relative",
  background: "#0d1117",
  minHeight: 0,
};

const bottomBarStyle: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  borderTop: "1px solid #30363d",
};

const NetlistParser: React.FC = () => {
  const [text, setText] = useState<string>(SAMPLE_NETLIST);
  const [circuit, setCircuit] = useState<Circuit | null>(null);
  const [inputValues, setInputValues] = useState<Record<string, 0 | 1>>({});
  const [outputValues, setOutputValues] = useState<Record<string, 0 | 1>>({});
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [flowKey, setFlowKey] = useState<number>(0);

  const circuitRef = useRef<Circuit | null>(null);
  const inputValuesRef = useRef<Record<string, 0 | 1>>({});

  useEffect(() => { circuitRef.current = circuit; }, [circuit]);
  useEffect(() => { inputValuesRef.current = inputValues; }, [inputValues]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) =>
      setNodes((nds) => applyNodeChanges(changes, nds)),
    [],
  );

  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setEdges((eds) => applyEdgeChanges(changes, eds));
    if (circuitRef.current) {
      const sim = simulateCircuit(circuitRef.current, inputValuesRef.current);
      setOutputValues(sim.outputValues);
    }
  }, []);

  const handleParse = useCallback(() => {
    try {
      const parsed = parseNetlist(text);
      const fixed = fixOutputs(parsed);

      const initialInputs: Record<string, 0 | 1> = {};
      for (const name of fixed.inputs) initialInputs[name] = 0;

      const sim = simulateCircuit(fixed, initialInputs);
      const layout = buildLayout(fixed);

      setCircuit(fixed);
      setInputValues(initialInputs);
      setOutputValues(sim.outputValues);
      setNodes(layout.nodes);
      setEdges(layout.edges);
      setError(null);
      setFlowKey((k) => k + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to parse netlist.");
      setCircuit(null);
      setInputValues({});
      setOutputValues({});
      setNodes([]);
      setEdges([]);
    }
  }, [text]);

  const handleInputChange = useCallback(
    (name: string, newValue: 0 | 1) => {
      if (!circuit) return;
      const updated: Record<string, 0 | 1> = { ...inputValues, [name]: newValue };
      setInputValues(updated);
      const sim = simulateCircuit(circuit, updated);
      setOutputValues(sim.outputValues);
    },
    [circuit, inputValues],
  );

  return (
    <div style={containerStyle}>
      <div style={leftPanelStyle}>
        <div style={leftHeaderStyle}>Netlist</div>
        <textarea
          style={textareaStyle}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"NOR gate (transistor level)\nWIRE X\nPMOS A VDD X\nPMOS B X F\nNMOS A F GND\nNMOS B F GND\nNAND gate (transistor level)\nWIRE X\nPMOS A VDD F\nPMOS B VDD F\nNMOS A F X\nNMOS B X GND\nGate level\nNOR A B F"}
          spellCheck={false}
        />
        {error && <div style={errorStyle}>{error}</div>}
        <button type="button" style={buttonStyle} onClick={handleParse}>
          Parse &amp; Simulate
        </button>
      </div>

      <div style={rightPanelStyle}>
        <div style={canvasStyle}>
          <ReactFlow
            key={flowKey}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            defaultEdgeOptions={{ type: "smoothstep" }}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={16}
              size={1}
              color="#30363d"
            />
            <Controls />
          </ReactFlow>
        </div>
        <div style={bottomBarStyle}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <InputPanel
              inputs={circuit ? circuit.inputs : []}
              values={inputValues}
              onChange={handleInputChange}
            />
          </div>
          <OutputPanel
            outputs={circuit ? circuit.outputs : []}
            values={outputValues}
          />
        </div>
      </div>
    </div>
  );
};

export default NetlistParser;
