import {
  Circuit,
  CircuitComponent,
  GateType,
  SimulationState,
  Transistor,
  TransistorType,
} from "./types";

type Bit = 0 | 1;

function isTransistor(component: CircuitComponent): component is Transistor {
  return component.type === "PMOS" || component.type === "NMOS";
}

function isTransistorOn(type: TransistorType, gateValue: Bit): boolean {
  return type === "PMOS" ? gateValue === 0 : gateValue === 1;
}

function evaluateGate(type: GateType, values: Bit[]): Bit {
  switch (type) {
    case "NOT":
      return values[0] === 0 ? 1 : 0;
    case "AND":
      return values[0] === 1 && values[1] === 1 ? 1 : 0;
    case "OR":
      return values[0] === 1 || values[1] === 1 ? 1 : 0;
    case "NAND":
      return values[0] === 1 && values[1] === 1 ? 0 : 1;
    case "NOR":
      return values[0] === 1 || values[1] === 1 ? 0 : 1;
  }
}

function reachableThroughTransistors(
  startRail: "VDD" | "GND",
  transistorType: TransistorType,
  onTransistors: Transistor[],
): Set<string> {
  const oppositeRail = startRail === "VDD" ? "GND" : "VDD";
  const reached = new Set<string>([startRail]);
  const queue: string[] = [startRail];

  while (queue.length > 0) {
    const current = queue.shift() as string;
    for (const t of onTransistors) {
      if (t.type !== transistorType) continue;
      let neighbor: string | null = null;
      if (t.from === current) neighbor = t.to;
      else if (t.to === current) neighbor = t.from;
      if (neighbor === null) continue;
      if (reached.has(neighbor)) continue;
      if (neighbor === oppositeRail) continue;
      reached.add(neighbor);
      queue.push(neighbor);
    }
  }

  return reached;
}

export function simulateCircuit(
  circuit: Circuit,
  inputValues: Record<string, 0 | 1>,
): SimulationState {
  // VDD=1 and GND=0 are injected by SimulatorCanvas via inputValues
  // (resolved from canvas VDD/GND nodes and their edges)
  const nodeValues: Record<string, Bit> = {};

  for (const [name, value] of Object.entries(inputValues)) {
    nodeValues[name] = value;
  }

  const MAX_ITERATIONS = Math.max(10, circuit.components.length * 4 + 10);
  let changed = true;
  let iterations = 0;

  while (changed && iterations < MAX_ITERATIONS) {
    changed = false;
    iterations++;

    for (const component of circuit.components) {
      if (isTransistor(component)) continue;
      if (nodeValues[component.output] !== undefined) continue;

      const values: Bit[] = [];
      let allKnown = true;
      for (const inputName of component.inputs) {
        const v = nodeValues[inputName];
        if (v === undefined) {
          allKnown = false;
          break;
        }
        values.push(v);
      }
      if (!allKnown) continue;

      nodeValues[component.output] = evaluateGate(component.type, values);
      changed = true;
    }

    const onTransistors: Transistor[] = [];
    for (const component of circuit.components) {
      if (!isTransistor(component)) continue;
      const gateValue = nodeValues[component.gate];
      if (gateValue === undefined) continue;
      if (isTransistorOn(component.type, gateValue)) {
        onTransistors.push(component);
      }
    }

    if (onTransistors.length === 0) continue;

    const pulledDown = reachableThroughTransistors(
      "GND",
      "NMOS",
      onTransistors,
    );
    const pulledUp = reachableThroughTransistors(
      "VDD",
      "PMOS",
      onTransistors,
    );

    // FIX: Use Array.from() instead of for...of on Set (tsconfig target compatibility)
    Array.from(pulledDown).forEach(node => {
      if (node === "VDD" || node === "GND") return;
      if (nodeValues[node] !== 0) {
        nodeValues[node] = 0;
        changed = true;
      }
    });

    Array.from(pulledUp).forEach(node => {
      if (node === "VDD" || node === "GND") return;
      if (pulledDown.has(node)) return;
      if (nodeValues[node] !== 1) {
        nodeValues[node] = 1;
        changed = true;
      }
    });
  }

  const outputValues: Record<string, Bit> = {};
  for (const name of circuit.outputs) {
    const v = nodeValues[name];
    if (v !== undefined) {
      outputValues[name] = v;
    }
  }

  return {
    inputValues: { ...inputValues },
    outputValues,
    nodeValues,
  };
}