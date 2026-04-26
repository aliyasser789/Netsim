import {
  Circuit,
  CircuitComponent,
  ComponentType,
  Gate,
  GateType,
  Transistor,
  TransistorType,
} from "./types";

const TRANSISTOR_TYPES: readonly TransistorType[] = ["PMOS", "NMOS"];
const BINARY_GATE_TYPES: readonly GateType[] = ["NAND", "NOR", "AND", "OR"];
const UNARY_GATE_TYPES: readonly GateType[] = ["NOT"];
const COMPONENT_TYPES: readonly ComponentType[] = [
  ...TRANSISTOR_TYPES,
  ...BINARY_GATE_TYPES,
  ...UNARY_GATE_TYPES,
];

function isTransistorType(token: string): token is TransistorType {
  return (TRANSISTOR_TYPES as readonly string[]).includes(token);
}

function isBinaryGateType(token: string): token is GateType {
  return (BINARY_GATE_TYPES as readonly string[]).includes(token);
}

function isUnaryGateType(token: string): token is GateType {
  return (UNARY_GATE_TYPES as readonly string[]).includes(token);
}

function isComponentTypeToken(token: string): boolean {
  return (COMPONENT_TYPES as readonly string[]).includes(token);
}

function isPowerRail(name: string): boolean {
  return name === "VDD" || name === "GND";
}

function isTransistor(component: CircuitComponent): component is Transistor {
  return component.type === "PMOS" || component.type === "NMOS";
}

export function parseNetlist(text: string): Circuit {
  const lines = text.split(/\r?\n/);
  const components: CircuitComponent[] = [];
  const internalWires = new Set<string>();

  const transistorCounts: Record<TransistorType, number> = { PMOS: 0, NMOS: 0 };
  const gateCounts: Record<GateType, number> = {
    NAND: 0,
    NOR: 0,
    AND: 0,
    OR: 0,
    NOT: 0,
  };

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;

    const tokens = trimmed.split(/\s+/);
    const type = tokens[0];

    if (type === "WIRE") {
      if (tokens.length >= 2) internalWires.add(tokens[1]);
      continue;
    } else if (isTransistorType(type)) {
      if (tokens.length < 4) {
        throw new Error(
          `Line ${i + 1}: ${type} requires 3 arguments (GATE FROM TO).`,
        );
      }
      transistorCounts[type] += 1;
      const transistor: Transistor = {
        id: `${type}${transistorCounts[type]}`,
        type,
        gate: tokens[1],
        from: tokens[2],
        to: tokens[3],
      };
      components.push(transistor);
    } else if (isBinaryGateType(type)) {
      if (tokens.length < 4) {
        throw new Error(
          `Line ${i + 1}: ${type} requires 3 arguments (IN1 IN2 OUTPUT).`,
        );
      }
      gateCounts[type] += 1;
      const gate: Gate = {
        id: `${type}${gateCounts[type]}`,
        type,
        inputs: [tokens[1], tokens[2]],
        output: tokens[3],
      };
      components.push(gate);
    } else if (isUnaryGateType(type)) {
      if (tokens.length < 3) {
        throw new Error(
          `Line ${i + 1}: NOT requires 2 arguments (IN OUTPUT).`,
        );
      }
      gateCounts[type] += 1;
      const gate: Gate = {
        id: `${type}${gateCounts[type]}`,
        type,
        inputs: [tokens[1]],
        output: tokens[2],
      };
      components.push(gate);
    } else {
      throw new Error(`Line ${i + 1}: unknown component type "${type}".`);
    }

  }

  // Pre-collect all gate/transistor output signals and all gate input signals
  const gateOutputSet = new Set<string>();
  const gateInputSet = new Set<string>();
  for (const component of components) {
    if (isTransistor(component)) {
      gateOutputSet.add(component.to);
      gateInputSet.add(component.gate);
    } else {
      gateOutputSet.add(component.output);
      for (const s of component.inputs) gateInputSet.add(s);
    }
  }

  const inputSet = new Set<string>();
  const inputs: string[] = [];
  const outputCandidates: string[] = [];

  for (const component of components) {
    if (isTransistor(component)) {
      const signal = component.gate;
      if (
        !isPowerRail(signal) &&
        !isComponentTypeToken(signal) &&
        !gateOutputSet.has(signal) &&
        !internalWires.has(signal) &&
        !inputSet.has(signal)
      ) {
        inputSet.add(signal);
        inputs.push(signal);
      }
      outputCandidates.push(component.to);
    } else {
      for (const signal of component.inputs) {
        if (
          !isPowerRail(signal) &&
          !isComponentTypeToken(signal) &&
          !gateOutputSet.has(signal) &&
          !internalWires.has(signal) &&
          !inputSet.has(signal)
        ) {
          inputSet.add(signal);
          inputs.push(signal);
        }
      }
      outputCandidates.push(component.output);
    }
  }

  const outputs: string[] = [];
  const outputSet = new Set<string>();
  for (const node of outputCandidates) {
    if (isPowerRail(node) || outputSet.has(node)) continue;
    if (gateInputSet.has(node)) continue;
    if (internalWires.has(node)) continue;
    outputSet.add(node);
    outputs.push(node);
  }

  return { components, inputs, outputs, internalWires: Array.from(internalWires) };
}
