import { useRef, useState } from "react";
import { useStore } from "../../state/store";
import { MUSICAL_KEYS, SCALES } from "../../utils/music";
import { exportWav, exportMp3, exportMidi } from "../../audio/export";
import { parseMidiFile } from "../../audio/midiImport";
import { serializeProject, deserializeProject } from "../../state/projectIO";

export function LeftPanel() {
  const project = useStore((s) => s.project);
  const setBpm = useStore((s) => s.setBpm);
  const setKey = useStore((s) => s.setKey);
  const setScale = useStore((s) => s.setScale);
  const setTimeSignature = useStore((s) => s.setTimeSignature);
  const setMasterVolume = useStore((s) => s.setMasterVolume);
  const renameProject = useStore((s) => s.renameProject);
  const loadProject = useStore((s) => s.loadProject);
  const importMidi = useStore((s) => s.importMidi);
  const initAudio = useStore((s) => s.initAudio);

  const [busy, setBusy] = useState<string | null>(null);
  const loadRef = useRef<HTMLInputElement>(null);
  const midiRef = useRef<HTMLInputElement>(null);

  const runExport = async (kind: "wav" | "mp3" | "midi") => {
    setBusy(kind);
    try {
      await initAudio();
      if (kind === "wav") await exportWav(project);
      else if (kind === "mp3") await exportMp3(project);
      else exportMidi(project);
    } catch (err) {
      alert(`Export failed: ${(err as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  const onSave = async () => {
    const json = await serializeProject(project);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name || "song"}.leitmotif.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const onLoad = async (file: File) => {
    await initAudio();
    try {
      const text = await file.text();
      const loaded = await deserializeProject(text);
      loadProject(loaded);
    } catch (err) {
      alert(`Could not load project: ${(err as Error).message}`);
    }
  };

  const onImportMidi = async (file: File) => {
    await initAudio();
    try {
      const data = await parseMidiFile(file);
      if (data.tracks.length === 0) {
        alert("That MIDI file has no notes to import.");
        return;
      }
      importMidi(data);
    } catch (err) {
      alert(`Could not import MIDI: ${(err as Error).message}`);
    }
  };

  return (
    <div className="left-panel">
      <div className="section">
        <h3>Project</h3>
        <div className="field-col">
          <label>Name</label>
          <input
            type="text"
            value={project.name}
            onChange={(e) => renameProject(e.target.value)}
          />
        </div>
      </div>

      <div className="section">
        <h3>Settings</h3>
        <div className="field">
          <label>BPM</label>
          <input
            type="number"
            min={20}
            max={300}
            value={project.bpm}
            style={{ width: 70 }}
            onChange={(e) => setBpm(Number(e.target.value) || project.bpm)}
          />
        </div>
        <div className="field">
          <label>Key</label>
          <select value={project.key} onChange={(e) => setKey(e.target.value)}>
            {MUSICAL_KEYS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Scale</label>
          <select value={project.scale} onChange={(e) => setScale(e.target.value as never)}>
            {SCALES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Time sig.</label>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <input
              type="number"
              min={1}
              max={16}
              value={project.timeSignature[0]}
              style={{ width: 46 }}
              onChange={(e) =>
                setTimeSignature([Number(e.target.value) || 4, project.timeSignature[1]])
              }
            />
            <span style={{ color: "var(--text-dim)" }}>/</span>
            <select
              value={project.timeSignature[1]}
              onChange={(e) =>
                setTimeSignature([project.timeSignature[0], Number(e.target.value)])
              }
            >
              {[2, 4, 8, 16].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field-col">
          <div className="field" style={{ marginBottom: 2 }}>
            <label>Master</label>
            <span className="value">{project.masterVolume.toFixed(0)} dB</span>
          </div>
          <input
            type="range"
            min={-40}
            max={6}
            step={1}
            value={project.masterVolume}
            onChange={(e) => setMasterVolume(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="section">
        <h3>Export</h3>
        <div className="btn-row">
          <button onClick={() => runExport("wav")} disabled={!!busy}>
            {busy === "wav" ? "Rendering…" : "WAV"}
          </button>
          <button onClick={() => runExport("mp3")} disabled={!!busy}>
            {busy === "mp3" ? "Rendering…" : "MP3"}
          </button>
          <button onClick={() => runExport("midi")} disabled={!!busy}>
            MIDI
          </button>
        </div>
      </div>

      <div className="section">
        <h3>Project file</h3>
        <div className="btn-row">
          <button onClick={onSave}>Save…</button>
          <button onClick={() => loadRef.current?.click()}>Load…</button>
          <input
            ref={loadRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onLoad(f);
              e.target.value = "";
            }}
          />
        </div>
        <div className="btn-row">
          <button onClick={() => midiRef.current?.click()}>Import MIDI…</button>
          <input
            ref={midiRef}
            type="file"
            accept=".mid,.midi,audio/midi"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onImportMidi(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>
    </div>
  );
}
