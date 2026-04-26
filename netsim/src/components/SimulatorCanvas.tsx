import React, { useState, useCallback, useEffect, DragEvent } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useEdgesState,
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  Connection,
  ConnectionMode,
  Edge,
  Node,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import TransistorNode from './TransistorNode';
import VddNode from './VddNode';
import GndNode from './GndNode';
import InputNode from './InputNode';
import JunctionNode from './JunctionNode';
import OutputNode from './OutputNode';
import InputPanel from './InputPanel';
import OutputPanel from './OutputPanel';
import { Circuit, Transistor, SimulationState, TransistorType } from '../logic/types';
import { simulateCircuit } from '../logic/simulator';

const nodeTypes = {
  transistor: TransistorNode,
  vdd: VddNode,
  gnd: GndNode,
  input: InputNode,
  junction: JunctionNode,
  output: OutputNode,
};

// ─── Wire-based circuit builder ───────────────────────────────────────────────

function buildCircuit(
  nodes: Node[],
  edges: Edge[],
): { circuit: Circuit; powerValues: Record<string, 0 | 1>; errors: string[] } {
  const transistorNodes = nodes.filter(n => n.type === 'transistor');
  const inputNodes = nodes.filter(n => n.type === 'input');
  const outputNodes = nodes.filter(n => n.type === 'output');
  const junctionNodes = nodes.filter(n => n.type === 'junction');
  const vddNodeIds = new Set(nodes.filter(n => n.type === 'vdd').map(n => n.id));
  const gndNodeIds = new Set(nodes.filter(n => n.type === 'gnd').map(n => n.id));

  const errors: string[] = [];
  const addError = (msg: string) => { if (!errors.includes(msg)) errors.push(msg); };
  const powerValues: Record<string, 0 | 1> = { VDD: 1, GND: 0 };

  const inputSignals = inputNodes.map(n => (n.data as { signalName: string }).signalName);
  const outputSignalNames = outputNodes.map(n => (n.data as { signalName: string }).signalName);

  if (transistorNodes.length > 0) {
    if (vddNodeIds.size === 0) addError('⚠️ Missing VDD node');
    if (gndNodeIds.size === 0) addError('⚠️ Missing GND node');
  }

  // ─── Pre-resolve each junction's true net name via BFS ──────────────────────
  // Builds adjacency for junction nodes only, then walks the graph (through
  // chained junctions) until it hits a named node (GND, VDD, output, input).
  // Priority: GND=0 > VDD=1 > OutputNode=2 > InputNode=3 > fallback=junc.id

  const junctionNeighbors = new Map<string, string[]>();
  for (const junc of junctionNodes) junctionNeighbors.set(junc.id, []);
  for (const edge of edges) {
    if (junctionNeighbors.has(edge.source)) junctionNeighbors.get(edge.source)!.push(edge.target);
    if (junctionNeighbors.has(edge.target)) junctionNeighbors.get(edge.target)!.push(edge.source);
  }

  const junctionNetName = new Map<string, string>();
  for (const junc of junctionNodes) {
    const visited = new Set<string>();
    const queue: string[] = [junc.id];
    let bestName: string | null = null;
    let bestPriority = 99;
    const tryName = (name: string, p: number) => { if (p < bestPriority) { bestPriority = p; bestName = name; } };

    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);

      if (gndNodeIds.has(id))       { tryName('GND', 0); continue; }
      if (vddNodeIds.has(id))       { tryName('VDD', 1); continue; }
      const outN = outputNodes.find(n => n.id === id);
      if (outN) { tryName((outN.data as { signalName: string }).signalName, 2); continue; }
      const inpN = inputNodes.find(n => n.id === id);
      if (inpN) { tryName((inpN.data as { signalName: string }).signalName, 3); continue; }
      // Continue traversal only through other junctions; stop at transistors
      if (junctionNeighbors.has(id)) {
        for (const nb of junctionNeighbors.get(id)!) {
          if (!visited.has(nb)) queue.push(nb);
        }
      }
    }
    junctionNetName.set(junc.id, bestName ?? junc.id);
  }

  // Returns the named net for power/input/output/junction nodes, null for transistors
  const getNamedNet = (nodeId: string): string | null => {
    if (vddNodeIds.has(nodeId)) return 'VDD';
    if (gndNodeIds.has(nodeId)) return 'GND';
    const inp = inputNodes.find(n => n.id === nodeId);
    if (inp) return (inp.data as { signalName: string }).signalName;
    const out = outputNodes.find(n => n.id === nodeId);
    if (out) return (out.data as { signalName: string }).signalName;
    if (junctionNetName.has(nodeId)) return junctionNetName.get(nodeId)!;
    return null;
  };

  const canonHandle = (h: string | null | undefined): 'gate' | 'from' | 'to' | null => {
    if (!h) return null;
    if (h.includes('gate')) return 'gate';
    if (h.includes('from')) return 'from';
    if (h.includes('to')) return 'to';
    return null;
  };

  type PortKey = string;
  const ufParent = new Map<PortKey, PortKey>();

  const ufFind = (k: PortKey): PortKey => {
    if (!ufParent.has(k)) { ufParent.set(k, k); return k; }
    const p = ufParent.get(k)!;
    if (p === k) return k;
    const root = ufFind(p);
    ufParent.set(k, root);
    return root;
  };

  const ufUnion = (a: PortKey, b: PortKey) => {
    const ra = ufFind(a), rb = ufFind(b);
    if (ra !== rb) ufParent.set(ra, rb);
  };

  for (const t of transistorNodes) {
    for (const h of ['gate', 'from', 'to']) {
      const p = `${t.id}:${h}`;
      ufParent.set(p, p);
    }
  }

  const portsWithEdges = new Set<PortKey>();
  const portNamedNet = new Map<PortKey, string>();

  for (const edge of edges) {
    const srcNamed = getNamedNet(edge.source);
    const tgtNamed = getNamedNet(edge.target);
    const srcIsTrans = transistorNodes.some(n => n.id === edge.source);
    const tgtIsTrans = transistorNodes.some(n => n.id === edge.target);
    const srcHandle = canonHandle(edge.sourceHandle);
    const tgtHandle = canonHandle(edge.targetHandle);

    const srcPort: PortKey | null = srcIsTrans && srcHandle ? `${edge.source}:${srcHandle}` : null;
    const tgtPort: PortKey | null = tgtIsTrans && tgtHandle ? `${edge.target}:${tgtHandle}` : null;

    if (srcPort) portsWithEdges.add(srcPort);
    if (tgtPort) portsWithEdges.add(tgtPort);

    if (srcPort && tgtNamed !== null) portNamedNet.set(srcPort, tgtNamed);
    if (tgtPort && srcNamed !== null) portNamedNet.set(tgtPort, srcNamed);

    if (srcPort && tgtPort) ufUnion(srcPort, tgtPort);
  }

  const rootToNamed = new Map<string, string>();
  Array.from(portNamedNet.entries()).forEach(([port, name]) => {
    rootToNamed.set(ufFind(port), name);
  });

  const rootWireName = new Map<string, string>();
  let netIdx = 0;

  const getWire = (transistorId: string, handle: 'gate' | 'from' | 'to'): string | null => {
    const port: PortKey = `${transistorId}:${handle}`;
    if (!portsWithEdges.has(port)) return null;
    const root = ufFind(port);
    if (rootToNamed.has(root)) return rootToNamed.get(root)!;
    if (!rootWireName.has(root)) rootWireName.set(root, `net${netIdx++}`);
    return rootWireName.get(root)!;
  };

  let hasUnwired = false;
  for (const t of transistorNodes) {
    const fromWire = getWire(t.id, 'from');
    const toWire = getWire(t.id, 'to');
    if (!getWire(t.id, 'gate') || !fromWire || !toWire) hasUnwired = true;
    if (fromWire === 'GND') addError('⚠️ Circuit error — GND connected where VDD is expected');
    if (toWire === 'VDD') addError('⚠️ Circuit error — VDD connected where GND is expected');
  }

  if (hasUnwired) {
    addError('⚠️ Unwired transistor — connect all handles (GATE, FROM, TO) before simulating');
  }

  if (errors.length > 0) {
    return { circuit: { components: [], inputs: inputSignals, outputs: [], internalWires: [] }, powerValues, errors };
  }

  const transistors: Transistor[] = transistorNodes.map(t => ({
    id: t.id,
    type: (t.data as { type: TransistorType }).type,
    gate: getWire(t.id, 'gate')!,
    from: getWire(t.id, 'from')!,
    to: getWire(t.id, 'to')!,
  }));

  // Use explicit OutputNode signal names if present, else auto-detect intermediate nets
  let outputs: string[];
  if (outputSignalNames.length > 0) {
    outputs = outputSignalNames;
  } else {
    const reserved = new Set(['VDD', 'GND', ...inputSignals]);
    const outputSet = new Set<string>();
    transistors.forEach(t => {
      if (!reserved.has(t.from)) outputSet.add(t.from);
      if (!reserved.has(t.to)) outputSet.add(t.to);
    });
    outputs = Array.from(outputSet);
  }

  return {
    circuit: { components: transistors, inputs: inputSignals, outputs, internalWires: [] },
    powerValues,
    errors: [],
  };
}

// ─── Pending node drops ───────────────────────────────────────────────────────

interface PendingInputDrop {
  position: { x: number; y: number };
}

interface PendingOutputDrop {
  position: { x: number; y: number };
}

// ─── Main canvas component ────────────────────────────────────────────────────

function SimulatorCanvasInner() {
  const { screenToFlowPosition } = useReactFlow();

  const [nodes, setNodes, onNodesChange] = useNodesState([] as Node[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([] as Edge[]);

  const [pendingInputDrop, setPendingInputDrop] = useState<PendingInputDrop | null>(null);
  const [inputSignalName, setInputSignalName] = useState('');

  const [pendingOutputDrop, setPendingOutputDrop] = useState<PendingOutputDrop | null>(null);
  const [outputSignalName, setOutputSignalName] = useState('');

  const [circuit, setCircuit] = useState<Circuit>({ components: [], inputs: [], outputs: [], internalWires: [] });
  const [inputValues, setInputValues] = useState<Record<string, 0 | 1>>({});
  const [powerValues, setPowerValues] = useState<Record<string, 0 | 1>>({ VDD: 1, GND: 0 });
  const [simState, setSimState] = useState<SimulationState | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    const { circuit: newCircuit, powerValues: newPower, errors: newErrors } = buildCircuit(nodes, edges);
    setCircuit(newCircuit);
    setPowerValues(newPower);
    setErrors(newErrors);
    setInputValues(prev => {
      const next: Record<string, 0 | 1> = {};
      newCircuit.inputs.forEach(inp => { next[inp] = prev[inp] ?? 0; });
      return next;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges]);

  useEffect(() => {
    if (circuit.components.length === 0) { setSimState(null); return; }
    setSimState(simulateCircuit(circuit, { ...powerValues, ...inputValues }));
  }, [circuit, inputValues, powerValues]);

  const onConnect = useCallback(
    (connection: Connection) => setEdges(eds => addEdge(connection, eds)),
    [setEdges],
  );

  const onDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const rawType = e.dataTransfer.getData('transistor-type');
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });

      if (rawType === 'vdd' || rawType === 'gnd') {
        setNodes(nds => [...nds, { id: `${rawType}-${Date.now()}`, type: rawType, position, data: {} }]);
        return;
      }

      if (rawType === 'input') {
        setPendingInputDrop({ position });
        setInputSignalName('');
        return;
      }

      if (rawType === 'output') {
        setPendingOutputDrop({ position });
        setOutputSignalName('');
        return;
      }

      if (rawType === 'junction') {
        const id = `junc-${Date.now()}`;
        setNodes(nds => [...nds, { id, type: 'junction', position, data: { label: id } }]);
        return;
      }

      const type = rawType as TransistorType;
      if (type !== 'PMOS' && type !== 'NMOS') return;

      setNodes(nds => [
        ...nds,
        { id: `t-${Date.now()}`, type: 'transistor', position, data: { type } },
      ]);
    },
    [screenToFlowPosition, setNodes],
  );

  const handleInputConfirm = useCallback(() => {
    if (!pendingInputDrop) return;
    const name = inputSignalName.trim();
    if (!name) return;
    setNodes(nds => [
      ...nds,
      { id: `inp-${Date.now()}`, type: 'input', position: pendingInputDrop.position, data: { signalName: name } },
    ]);
    setPendingInputDrop(null);
  }, [pendingInputDrop, inputSignalName, setNodes]);

  const handleOutputConfirm = useCallback(() => {
    if (!pendingOutputDrop) return;
    const name = outputSignalName.trim();
    if (!name) return;
    setNodes(nds => [
      ...nds,
      { id: `out-${Date.now()}`, type: 'output', position: pendingOutputDrop.position, data: { signalName: name } },
    ]);
    setPendingOutputDrop(null);
  }, [pendingOutputDrop, outputSignalName, setNodes]);

  const handleInputChange = useCallback((name: string, value: 0 | 1) => {
    setInputValues(prev => ({ ...prev, [name]: value }));
  }, []);

  const canConfirmInput = inputSignalName.trim() !== '';
  const canConfirmOutput = outputSignalName.trim() !== '';

  return (
    <div style={s.root}>
      {errors.length > 0 && (
        <div style={s.errorBanner}>
          {errors.map((err, i) => (
            <div key={i} style={i > 0 ? { marginTop: 6 } : undefined}>{err}</div>
          ))}
        </div>
      )}

      <div style={s.row}>
        <aside style={s.sidebar}>
          <span style={s.sidebarTitle}>Components</span>

          {(['PMOS', 'NMOS'] as TransistorType[]).map(type => (
            <div
              key={type}
              draggable
              onDragStart={e => { e.dataTransfer.setData('transistor-type', type); e.dataTransfer.effectAllowed = 'move'; }}
              style={sidebarItem(type)}
            >
              {type}
            </div>
          ))}

          {(['vdd', 'gnd'] as const).map(type => (
            <div
              key={type}
              draggable
              onDragStart={e => { e.dataTransfer.setData('transistor-type', type); e.dataTransfer.effectAllowed = 'move'; }}
              style={powerItem(type)}
            >
              {type.toUpperCase()}
            </div>
          ))}

          <div
            draggable
            onDragStart={e => { e.dataTransfer.setData('transistor-type', 'input'); e.dataTransfer.effectAllowed = 'move'; }}
            style={inputItem()}
          >
            INPUT
          </div>

          <div
            draggable
            onDragStart={e => { e.dataTransfer.setData('transistor-type', 'output'); e.dataTransfer.effectAllowed = 'move'; }}
            style={outputItem()}
          >
            OUTPUT
          </div>

          <div
            draggable
            onDragStart={e => { e.dataTransfer.setData('transistor-type', 'junction'); e.dataTransfer.effectAllowed = 'move'; }}
            style={junctionItem()}
          >
            JUNCTION
          </div>

          <span style={s.sidebarHint}>Drag onto canvas</span>
        </aside>

        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onDrop={onDrop}
          onDragOver={onDragOver}
          nodeTypes={nodeTypes}
          connectionMode={ConnectionMode.Loose}
          defaultEdgeOptions={{ type: 'smoothstep' }}
          fitView
          style={{ background: '#0d1117', flex: 1 }}
        >
          <Background variant={BackgroundVariant.Dots} color="#30363d" gap={20} size={1} />
          <Controls style={{ background: '#161b22', border: '1px solid #30363d' }} />
        </ReactFlow>
      </div>

      <div style={s.bottomBar}>
        <div style={{ flex: 1 }}>
          <InputPanel inputs={circuit.inputs} values={inputValues} onChange={handleInputChange} />
        </div>
        <OutputPanel outputs={circuit.outputs} values={simState?.outputValues ?? {}} />
      </div>

      {/* INPUT node name modal */}
      {pendingInputDrop && (
        <div style={s.overlay} onClick={() => setPendingInputDrop(null)}>
          <div
            style={s.modal}
            onClick={e => e.stopPropagation()}
            onKeyDown={e => {
              if (e.key === 'Enter') handleInputConfirm();
              if (e.key === 'Escape') setPendingInputDrop(null);
            }}
          >
            <div style={s.modalTitle}>
              <span style={{ color: '#3fb950' }}>INPUT</span> Signal
            </div>

            <label style={s.fieldLabel}>
              Signal name
              <input
                autoFocus
                style={s.fieldInput}
                value={inputSignalName}
                onChange={e => setInputSignalName(e.target.value)}
                placeholder="e.g. A"
              />
            </label>

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button
                style={{ ...s.confirmBtn, opacity: canConfirmInput ? 1 : 0.45, cursor: canConfirmInput ? 'pointer' : 'default' }}
                onClick={handleInputConfirm}
                disabled={!canConfirmInput}
              >
                Add
              </button>
              <button style={s.cancelBtn} onClick={() => setPendingInputDrop(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OUTPUT node name modal */}
      {pendingOutputDrop && (
        <div style={s.overlay} onClick={() => setPendingOutputDrop(null)}>
          <div
            style={s.modal}
            onClick={e => e.stopPropagation()}
            onKeyDown={e => {
              if (e.key === 'Enter') handleOutputConfirm();
              if (e.key === 'Escape') setPendingOutputDrop(null);
            }}
          >
            <div style={s.modalTitle}>
              <span style={{ color: '#f0a040' }}>OUTPUT</span> Signal
            </div>

            <label style={s.fieldLabel}>
              Signal name
              <input
                autoFocus
                style={s.fieldInput}
                value={outputSignalName}
                onChange={e => setOutputSignalName(e.target.value)}
                placeholder="e.g. F"
              />
            </label>

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button
                style={{ ...s.confirmBtn, opacity: canConfirmOutput ? 1 : 0.45, cursor: canConfirmOutput ? 'pointer' : 'default' }}
                onClick={handleOutputConfirm}
                disabled={!canConfirmOutput}
              >
                Add
              </button>
              <button style={s.cancelBtn} onClick={() => setPendingOutputDrop(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SimulatorCanvas() {
  return (
    <ReactFlowProvider>
      <SimulatorCanvasInner />
    </ReactFlowProvider>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

function sidebarItem(type: TransistorType): React.CSSProperties {
  const accent = type === 'PMOS' ? '#f85149' : '#58a6ff';
  return {
    width: '100%',
    padding: '10px 0',
    textAlign: 'center',
    background: 'transparent',
    border: `1.5px solid ${accent}`,
    borderRadius: 8,
    color: accent,
    fontWeight: 700,
    fontSize: 13,
    cursor: 'grab',
    userSelect: 'none',
    letterSpacing: 0.5,
  };
}

function powerItem(type: 'vdd' | 'gnd'): React.CSSProperties {
  const accent = type === 'vdd' ? '#f0c040' : '#8b949e';
  return {
    width: '100%',
    padding: '10px 0',
    textAlign: 'center',
    background: 'transparent',
    border: `1.5px solid ${accent}`,
    borderRadius: 8,
    color: accent,
    fontWeight: 700,
    fontSize: 13,
    cursor: 'grab',
    userSelect: 'none',
    letterSpacing: 0.5,
  };
}

function inputItem(): React.CSSProperties {
  return {
    width: '100%',
    padding: '10px 0',
    textAlign: 'center',
    background: 'transparent',
    border: '1.5px solid #3fb950',
    borderRadius: 8,
    color: '#3fb950',
    fontWeight: 700,
    fontSize: 13,
    cursor: 'grab',
    userSelect: 'none',
    letterSpacing: 0.5,
  };
}

function outputItem(): React.CSSProperties {
  return {
    width: '100%',
    padding: '10px 0',
    textAlign: 'center',
    background: 'transparent',
    border: '1.5px solid #f0a040',
    borderRadius: 8,
    color: '#f0a040',
    fontWeight: 700,
    fontSize: 13,
    cursor: 'grab',
    userSelect: 'none',
    letterSpacing: 0.5,
  };
}

function junctionItem(): React.CSSProperties {
  return {
    width: '100%',
    padding: '10px 0',
    textAlign: 'center',
    background: 'transparent',
    border: '1.5px solid #c9d1d9',
    borderRadius: 8,
    color: '#c9d1d9',
    fontWeight: 700,
    fontSize: 13,
    cursor: 'grab',
    userSelect: 'none',
    letterSpacing: 0.5,
  };
}

const s: Record<string, React.CSSProperties> = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    background: '#0d1117',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  errorBanner: {
    background: '#3d1f1f',
    border: '1px solid #f85149',
    borderRadius: 8,
    padding: '10px 16px',
    color: '#f85149',
    fontSize: 13,
    fontWeight: 500,
    margin: '8px 8px 0',
    flexShrink: 0,
    lineHeight: '1.5',
  },
  row: {
    display: 'flex',
    flex: 1,
    overflow: 'hidden',
  },
  sidebar: {
    width: 120,
    background: '#161b22',
    borderRight: '1px solid #30363d',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: '20px 10px',
    gap: 10,
    flexShrink: 0,
  },
  sidebarTitle: {
    color: '#8b949e',
    fontSize: 10,
    fontWeight: 600,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  sidebarHint: {
    color: '#6e7681',
    fontSize: 9,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: '1.4',
  },
  bottomBar: {
    display: 'flex',
    borderTop: '1px solid #30363d',
    background: '#0d1117',
    flexShrink: 0,
  },
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.72)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  },
  modal: {
    background: '#161b22',
    border: '1px solid #30363d',
    borderRadius: 12,
    padding: '24px 28px',
    minWidth: 280,
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    boxShadow: '0 20px 60px rgba(0,0,0,0.7)',
  },
  modalTitle: {
    color: '#e6edf3',
    fontSize: 16,
    fontWeight: 700,
    marginBottom: 2,
  },
  fieldLabel: {
    color: '#8b949e',
    fontSize: 12,
    fontWeight: 600,
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
  },
  fieldInput: {
    background: '#0d1117',
    border: '1px solid #30363d',
    borderRadius: 6,
    color: '#e6edf3',
    fontSize: 14,
    padding: '7px 10px',
    outline: 'none',
    fontFamily: 'ui-monospace, Consolas, monospace',
  },
  confirmBtn: {
    flex: 1,
    padding: '8px 0',
    background: '#238636',
    border: '1px solid #2ea043',
    borderRadius: 6,
    color: '#fff',
    fontWeight: 600,
    fontSize: 13,
    transition: 'opacity 0.1s',
  },
  cancelBtn: {
    flex: 1,
    padding: '8px 0',
    background: 'transparent',
    border: '1px solid #30363d',
    borderRadius: 6,
    color: '#8b949e',
    fontWeight: 600,
    fontSize: 13,
    cursor: 'pointer',
  },
};
