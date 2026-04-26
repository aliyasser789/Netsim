export type TransistorType = "PMOS" | "NMOS";

export type GateType = "NAND" | "NOR" | "AND" | "OR" | "NOT";

export type ComponentType = TransistorType | GateType;

export interface Transistor {
  id: string;
  type: TransistorType;
  gate: string;
  from: string;
  to: string;
}

export interface Gate {
  id: string;
  type: GateType;
  inputs: string[];
  output: string;
}

export type CircuitComponent = Transistor | Gate;

export interface Circuit {
  components: CircuitComponent[];
  inputs: string[];
  outputs: string[];
  internalWires: string[];
}

export interface SimulationState {
  inputValues: Record<string, 0 | 1>;
  outputValues: Record<string, 0 | 1>;
  nodeValues: Record<string, 0 | 1>;
}
