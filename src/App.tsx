import { useState } from "react";
import { useStore } from "./state/store";
import { usePlayhead } from "./hooks/usePlayhead";
import { TopBar } from "./components/TopBar/TopBar";
import { PianoRoll } from "./components/BeatEditor/PianoRoll";
import { Timeline } from "./components/Timeline/Timeline";
import { LeftPanel } from "./components/LeftPanel/LeftPanel";
import { Inspector } from "./components/RightPanel/Inspector";
import { EditScopeDialog } from "./components/Dialogs/EditScopeDialog";

export function App() {
  usePlayhead();
  const audioReady = useStore((s) => s.audioReady);
  const initAudio = useStore((s) => s.initAudio);
  const editDialog = useStore((s) => s.editDialog);
  const [starting, setStarting] = useState(false);

  const start = async () => {
    setStarting(true);
    await initAudio();
  };

  return (
    <div className="app">
      <TopBar />
      <LeftPanel />
      <div className="center-panel">
        <PianoRoll />
      </div>
      <Timeline />
      <Inspector />

      {editDialog && <EditScopeDialog />}

      {!audioReady && (
        <div className="audio-overlay">
          <div className="card">
            <h1>
              leit<b>motif</b>
            </h1>
            <p>An all-in-one chiptune studio. Click to enable audio and start making music.</p>
            <button className="primary" onClick={start} disabled={starting}>
              {starting ? "Starting…" : "▶  Enter Studio"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
