import { useRef } from "react";
import * as Tone from "tone";
import { useStore } from "../../state/store";
import { CHIPTUNE_PRESETS } from "../../audio/instruments";
import { detectPitch } from "../../audio/pitchDetect";
import { midiToName } from "../../utils/music";
import type { Instrument } from "../../state/types";
import { id } from "../../utils/id";

const SAMPLE_COLORS = ["#f7c948", "#9d7bff", "#ff8f6b", "#5ad1e0", "#ff6bb5", "#9bd35a"];

export function TopBar() {
  const fileRef = useRef<HTMLInputElement>(null);

  const isPlaying = useStore((s) => s.isPlaying);
  const togglePlay = useStore((s) => s.togglePlay);
  const stop = useStore((s) => s.stop);
  const bpm = useStore((s) => s.project.bpm);
  const setBpm = useStore((s) => s.setBpm);

  const instruments = useStore((s) => s.project.instruments);
  const previewInstrumentId = useStore((s) => s.previewInstrumentId);
  const setPreviewInstrument = useStore((s) => s.setPreviewInstrument);
  const setSelectedInstrument = useStore((s) => s.setSelectedInstrument);
  const addInstrumentFromPreset = useStore((s) => s.addInstrumentFromPreset);
  const addCustomInstrument = useStore((s) => s.addCustomInstrument);
  const initAudio = useStore((s) => s.initAudio);

  const onAddPreset = (index: number) => {
    if (index < 0) return;
    const newId = addInstrumentFromPreset(index);
    setPreviewInstrument(newId);
  };

  const onPickFile = () => fileRef.current?.click();

  const onImport = async (file: File) => {
    await initAudio();
    const arrayBuf = await file.arrayBuffer();
    const audioBuf = await Tone.getContext().rawContext.decodeAudioData(arrayBuf);
    const detected = detectPitch(audioBuf);
    const color = SAMPLE_COLORS[Math.floor(Math.random() * SAMPLE_COLORS.length)];
    const inst: Instrument = {
      id: id(),
      name: file.name.replace(/\.[^.]+$/, ""),
      color,
      kind: "sample",
      sample: {
        buffer: audioBuf,
        fileName: file.name,
        rootNote: detected.midi,
        tuningCents: 0,
        clarity: detected.clarity,
      },
      effects: [],
      volume: -6,
      pan: 0,
    };
    addCustomInstrument(inst);
    setPreviewInstrument(inst.id);
  };

  return (
    <div className="topbar">
      <div className="brand">
        <img src="/banner.png" alt="leitmotif" className="brand-banner" />
      </div>

      <div className="group">
        <button
          className="transport-btn"
          onClick={togglePlay}
          title={isPlaying ? "Stop (Space)" : "Play (Space)"}
        >
          {isPlaying ? "■" : "▶"}
        </button>
        <button className="transport-btn ghost" onClick={stop} title="Stop & rewind">
          ⏮
        </button>
      </div>

      <div className="group">
        <label>BPM</label>
        <input
          className="bpm-input"
          type="number"
          min={20}
          max={300}
          value={bpm}
          onChange={(e) => setBpm(Number(e.target.value) || bpm)}
        />
      </div>

      <div className="spacer" />

      <div className="group">
        <label>Instrument</label>
        <select
          value={previewInstrumentId}
          onChange={(e) => {
            setPreviewInstrument(e.target.value);
            setSelectedInstrument(e.target.value);
          }}
          title="Instrument used to audition notes in the beat editor"
        >
          {instruments.map((inst) => (
            <option key={inst.id} value={inst.id}>
              {inst.name}
              {inst.kind === "sample" && inst.sample
                ? ` · ${midiToName(inst.sample.rootNote)}`
                : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="group">
        <select
          value=""
          onChange={(e) => {
            onAddPreset(Number(e.target.value));
            e.target.value = "";
          }}
          title="Add a chiptune preset to the instrument bank"
        >
          <option value="">＋ Preset…</option>
          {CHIPTUNE_PRESETS.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
        </select>
        <button onClick={onPickFile} title="Import an audio file as a pitched instrument">
          Import…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onImport(f);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
