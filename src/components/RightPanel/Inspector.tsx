import { useStore } from "../../state/store";
import type { ChiptuneWave, EffectType, Instrument } from "../../state/types";
import { EFFECT_LABELS, EFFECT_PARAM_META } from "../../audio/effects";
import { midiToName } from "../../utils/music";

const WAVES: ChiptuneWave[] = ["square", "pulse", "triangle", "sawtooth", "noise"];
const EFFECT_TYPES: EffectType[] = ["reverb", "delay", "distortion", "eq3"];

export function Inspector() {
  const instruments = useStore((s) => s.project.instruments);
  const selectedInstrumentId = useStore((s) => s.selectedInstrumentId);
  const updateInstrument = useStore((s) => s.updateInstrument);
  const addEffect = useStore((s) => s.addEffect);
  const updateEffect = useStore((s) => s.updateEffect);
  const toggleEffect = useStore((s) => s.toggleEffect);
  const removeEffect = useStore((s) => s.removeEffect);

  const inst = instruments.find((i) => i.id === selectedInstrumentId) ?? instruments[0];
  if (!inst) {
    return (
      <div className="right-panel">
        <div className="empty-hint">No instrument selected.</div>
      </div>
    );
  }

  const patchChiptune = (patch: Partial<NonNullable<Instrument["chiptune"]>>) => {
    if (!inst.chiptune) return;
    updateInstrument(inst.id, { chiptune: { ...inst.chiptune, ...patch } });
  };
  const patchEnvelope = (patch: Partial<NonNullable<Instrument["chiptune"]>["envelope"]>) => {
    if (!inst.chiptune) return;
    updateInstrument(inst.id, {
      chiptune: { ...inst.chiptune, envelope: { ...inst.chiptune.envelope, ...patch } },
    });
  };
  const patchSample = (patch: Partial<NonNullable<Instrument["sample"]>>) => {
    if (!inst.sample) return;
    updateInstrument(inst.id, { sample: { ...inst.sample, ...patch } });
  };

  return (
    <div className="right-panel">
      <div className="section">
        <h3>Inspector — {inst.kind === "sample" ? "Sample" : "Chiptune"}</h3>
        <div className="field">
          <label>Name</label>
          <input
            type="text"
            value={inst.name}
            style={{ width: 150 }}
            onChange={(e) => updateInstrument(inst.id, { name: e.target.value })}
          />
        </div>
        <div className="field">
          <label>Color</label>
          <input
            type="color"
            value={inst.color}
            onChange={(e) => updateInstrument(inst.id, { color: e.target.value })}
          />
        </div>
      </div>

      <div className="section">
        <h3>Mix</h3>
        <Slider
          label="Volume"
          min={-40}
          max={6}
          step={1}
          value={inst.volume}
          suffix=" dB"
          onChange={(v) => updateInstrument(inst.id, { volume: v })}
        />
        <Slider
          label="Pan"
          min={-1}
          max={1}
          step={0.05}
          value={inst.pan}
          onChange={(v) => updateInstrument(inst.id, { pan: v })}
        />
      </div>

      {inst.kind === "chiptune" && inst.chiptune && (
        <div className="section">
          <h3>Synth</h3>
          <div className="field">
            <label>Wave</label>
            <select
              value={inst.chiptune.wave}
              onChange={(e) => patchChiptune({ wave: e.target.value as ChiptuneWave })}
            >
              {WAVES.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>
          {inst.chiptune.wave === "pulse" && (
            <Slider
              label="Pulse width"
              min={0.05}
              max={0.95}
              step={0.05}
              value={inst.chiptune.pulseWidth ?? 0.5}
              onChange={(v) => patchChiptune({ pulseWidth: v })}
            />
          )}
          <Slider
            label="Attack"
            min={0.001}
            max={1}
            step={0.001}
            value={inst.chiptune.envelope.attack}
            onChange={(v) => patchEnvelope({ attack: v })}
          />
          <Slider
            label="Decay"
            min={0}
            max={1.5}
            step={0.01}
            value={inst.chiptune.envelope.decay}
            onChange={(v) => patchEnvelope({ decay: v })}
          />
          <Slider
            label="Sustain"
            min={0}
            max={1}
            step={0.01}
            value={inst.chiptune.envelope.sustain}
            onChange={(v) => patchEnvelope({ sustain: v })}
          />
          <Slider
            label="Release"
            min={0.01}
            max={2}
            step={0.01}
            value={inst.chiptune.envelope.release}
            onChange={(v) => patchEnvelope({ release: v })}
          />
        </div>
      )}

      {inst.kind === "sample" && inst.sample && (
        <div className="section">
          <h3>Sample</h3>
          <div className="field">
            <label>File</label>
            <span className="value" style={{ minWidth: 0, fontSize: 11 }}>
              {inst.sample.fileName}
            </span>
          </div>
          <div className="field">
            <label>Root note</label>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                className="tl-mini-btn"
                onClick={() => patchSample({ rootNote: inst.sample!.rootNote - 1 })}
              >
                −
              </button>
              <span className="value">{midiToName(inst.sample.rootNote)}</span>
              <button
                className="tl-mini-btn"
                onClick={() => patchSample({ rootNote: inst.sample!.rootNote + 1 })}
              >
                +
              </button>
            </div>
          </div>
          <Slider
            label="Fine tune"
            min={-100}
            max={100}
            step={1}
            value={inst.sample.tuningCents}
            suffix=" ¢"
            onChange={(v) => patchSample({ tuningCents: v })}
          />
          <div className="field">
            <label>Detection</label>
            <span className="value" style={{ minWidth: 0 }}>
              {(inst.sample.clarity * 100).toFixed(0)}% clarity
            </span>
          </div>
          <p className="empty-hint" style={{ padding: "4px 0" }}>
            Pitched across the keyboard with length preserved (time-stretch).
          </p>
        </div>
      )}

      <div className="section">
        <h3>Effects</h3>
        {inst.effects.length === 0 && (
          <div className="empty-hint" style={{ padding: "0 0 8px" }}>
            No effects yet.
          </div>
        )}
        {inst.effects.map((fx) => (
          <div className="fx-card" key={fx.id}>
            <div className="fx-head">
              <span className="name">{EFFECT_LABELS[fx.type]}</span>
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  className={`tl-mini-btn ${fx.enabled ? "toggle-on" : ""}`}
                  onClick={() => toggleEffect(inst.id, fx.id)}
                  title={fx.enabled ? "Bypass" : "Enable"}
                >
                  {fx.enabled ? "on" : "off"}
                </button>
                <button className="tl-mini-btn" onClick={() => removeEffect(inst.id, fx.id)}>
                  ✕
                </button>
              </div>
            </div>
            {Object.entries(EFFECT_PARAM_META[fx.type]).map(([key, meta]) => {
              const [min, max, step, label] = meta;
              return (
                <Slider
                  key={key}
                  label={label}
                  min={min}
                  max={max}
                  step={step}
                  value={fx.params[key]}
                  onChange={(v) => updateEffect(inst.id, fx.id, { [key]: v })}
                />
              );
            })}
          </div>
        ))}
        <select
          value=""
          onChange={(e) => {
            if (e.target.value) addEffect(inst.id, e.target.value as EffectType);
            e.target.value = "";
          }}
        >
          <option value="">＋ Add effect…</option>
          {EFFECT_TYPES.map((t) => (
            <option key={t} value={t}>
              {EFFECT_LABELS[t]}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

interface SliderProps {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  suffix?: string;
  onChange: (v: number) => void;
}

function Slider({ label, min, max, step, value, suffix, onChange }: SliderProps) {
  return (
    <div className="field-col">
      <div className="field" style={{ marginBottom: 2 }}>
        <label>{label}</label>
        <span className="value">
          {value.toFixed(step < 1 ? 2 : 0)}
          {suffix ?? ""}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
