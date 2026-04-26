import React, { useCallback, useState } from "react";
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
import "@xyflow/react/dist/style.css";

import { parseNetlist } from "../logic/parser";
import { simulateCircuit } from "../logic/simulator";
import { Circuit, CircuitComponent, Gate, Transistor } from "../logic/types";
import TransistorNode from "./TransistorNode";
import GateNode from "./GateNode";
import InputPanel from "./InputPanel";
import OutputPanel from "./OutputPanel";

const nodeTypes: NodeTypes = {
  transistor: TransistorNode as unknown as NodeTypes[string],
  gate: GateNode as unknown as NodeTypes[string],
};

const SAMPLE_NETLIST = `# NOR Gate (transistor level)
PMOS A VDD F
PMOS B VDD F
NMOS A F GND
NMOS B F GND`;

function isTransistor(c: CircuitComponent): c is Transistor {
  return c.type === "PMOS" || c.type === "NMOS";
}

// Parser bug fix: a node that feeds a transistor's FROM port is an
// intermediate wire (e.g. X in a NAND stack), not a circuit output.
function fixOutputs(circuit: Circuit): Circuit {
  const transistorFromNodes = new Set<string>();
  const transistorToNodes = new Set<string>();

  for (const c of circuit.components) {
    if (isTransistor(c)) {
      transistorFromNodes.add(c.from);
      transistorToNodes.add(c.to);
    }
  }

  // A node is a true intermediate wire only if it appears as FROM
  // in one transistor AND as TO in another — like X in a NAND stack.
  // Real outputs like F appear as FROM in NMOS but also as TO in PMOS.
  return {
    ...circuit,
    outputs: circuit.outputs.filter((o) => {
      if (!transistorFromNodes.has(o)) return true;
      if (transistorToNodes.has(o)) return true;
      return false;
    }),
  };
}

interface LayoutResult {
  nodes: Node[];
  edges: Edge[];
}

function buildLayout(circuit: Circuit): LayoutResult {
  const SPACING_X = 180;
  const X_START = 60;
  const TOP_Y = 40;
  const MID_Y = 240;
  const BOT_Y = 440;

  const pmos: Transistor[] = [];
  const nmos: Transistor[] = [];
  const gates: Gate[] = [];
  for (const c of circuit.components) {
    if (c.type === "PMOS") pmos.push(c as Transistor);
    else if (c.type === "NMOS") nmos.push(c as Transistor);
    else gates.push(c as Gate);
  }

  const flowNodes: Node[] = [];

  pmos.forEach((t, i) => {
    flowNodes.push({
      id: t.id,
      type: "transistor",
      position: { x: X_START + i * SPACING_X, y: TOP_Y },
      data: { type: t.type, gate: t.gate, from: t.from, to: t.to },
    });
  });

  gates.forEach((g, i) => {
    flowNodes.push({
      id: g.id,
      type: "gate",
      position: { x: X_START + i * SPACING_X, y: MID_Y },
      data: { type: g.type, inputs: g.inputs, output: g.output },
    });
  });

  nmos.forEach((t, i) => {
    flowNodes.push({
      id: t.id,
      type: "transistor",
      position: { x: X_START + i * SPACING_X, y: BOT_Y },
      data: { type: t.type, gate: t.gate, from: t.from, to: t.to },
    });
  });

  // For every shared signal, collect the handle refs that touch it.
  // TransistorNode exposes both source and target handles per port; gate
  // inputs are target-only and gate outputs are source-only.
  type HandleRef = {
    compId: string;
    sourceHandle?: string;
    targetHandle?: string;
  };

  const signalRefs: Record<string, HandleRef[]> = {};
  const push = (signal: string, ref: HandleRef) => {
    if (!signalRefs[signal]) signalRefs[signal] = [];
    signalRefs[signal].push(ref);
  };

  for (const c of circuit.components) {
    if (isTransistor(c)) {
      push(c.gate, {
        compId: c.id,
        sourceHandle: "gate-source",
        targetHandle: "gate-target",
      });
      push(c.from, {
        compId: c.id,
        sourceHandle: "from-source",
        targetHandle: "from-target",
      });
      push(c.to, {
        compId: c.id,
        sourceHandle: "to-source",
        targetHandle: "to-target",
      });
    } else {
      c.inputs.forEach((name, idx) => {
        push(name, { compId: c.id, targetHandle: `in-${idx}` });
      });
      push(c.output, { compId: c.id, sourceHandle: "out" });
    }
  }

  const flowEdges: Edge[] = [];
  let edgeCounter = 0;

  for (const [signal, refs] of Object.entries(signalRefs)) {
    if (signal === "VDD" || signal === "GND") continue;
    if (refs.length < 2) continue;

    // Order so source-capable refs come first; this maximises the chance
    // that consecutive pairs in the chain produce a valid source -> target.
    const ordered = [...refs].sort((a, b) => {
      const aHas = a.sourceHandle ? 0 : 1;
      const bHas = b.sourceHandle ? 0 : 1;
      return aHas - bHas;
    });

    for (let i = 0; i < ordered.length - 1; i++) {
      const src = ordered[i];
      const tgt = ordered[i + 1];
      if (!src.sourceHandle || !tgt.targetHandle) continue;
      flowEdges.push({
        id: `e-${signal}-${edgeCounter++}`,
        source: src.compId,
        target: tgt.compId,
        sourceHandle: src.sourceHandle,
        targetHandle: tgt.targetHandle,
        label: signal,
        style: { stroke: "#58a6ff", strokeWidth: 1.5 },
        labelStyle: { fill: "#c9d1d9", fontSize: 10 },
        labelBgStyle: { fill: "#161b22" },
        labelBgPadding: [4, 2],
      });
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
  // Bumped on every successful parse so React Flow re-mounts and `fitView`
  // re-runs against the new layout.
  const [flowKey, setFlowKey] = useState<number>(0);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) =>
      setNodes((nds) => applyNodeChanges(changes, nds)),
    [],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) =>
      setEdges((eds) => applyEdgeChanges(changes, eds)),
    [],
  );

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
      const updated: Record<string, 0 | 1> = {
        ...inputValues,
        [name]: newValue,
      };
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
          placeholder={"PMOS A VDD F\nNMOS A F GND"}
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
            defaultEdgeOptions={{ type: 'smoothstep' }}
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
