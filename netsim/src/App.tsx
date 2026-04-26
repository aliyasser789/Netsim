import { useState } from "react";
import ToggleSwitch from "./components/ToggleSwitch";
import NetlistParser from "./components/NetlistParser";
import SimulatorCanvas from "./components/SimulatorCanvas";

type Mode = "simulator" | "parser";

function App() {
  const [mode, setMode] = useState<Mode>("simulator");

  return (
    <>
      <ToggleSwitch mode={mode} onChange={setMode} />
      {mode === "parser" ? <NetlistParser /> : <SimulatorCanvas />}
    </>
  );
}

export default App;
