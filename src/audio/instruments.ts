import * as Tone from "tone";
import type { ChiptuneConfig, Instrument } from "../state/types";
import { createEffectNode } from "./effects";
import { midiToFreq } from "../utils/music";
import { SampleBufferCache } from "./customSampler";
import { id } from "../utils/id";

/** A live, playable audio graph for one Instrument. */
export interface InstrumentNode {
  /** Tail of the chain — connect this to the master bus. */
  output: Tone.ToneAudioNode;
  /** Schedule a note. `time` is in Tone transport/context seconds. */
  triggerNote(midi: number, durationSec: number, time: number, velocity: number): void;
  /** Audition immediately (used by the piano roll / side piano). */
  triggerNow(midi: number, durationSec: number, velocity?: number): void;
  /** Stop any ringing voices (e.g. on transport stop). */
  releaseAll(): void;
  dispose(): void;
}

const DEFAULT_ENVELOPE = { attack: 0.005, decay: 0.1, sustain: 0.7, release: 0.2 };

/** Preset chiptune instruments available in the top-bar selector. */
export const CHIPTUNE_PRESETS: Omit<Instrument, "id">[] = [
  {
    name: "Square Lead",
    color: "#4f8cff",
    kind: "chiptune",
    chiptune: { wave: "square", envelope: { ...DEFAULT_ENVELOPE } },
    effects: [],
    volume: -8,
    pan: 0,
  },
  {
    name: "Pulse 25%",
    color: "#ff7ad9",
    kind: "chiptune",
    chiptune: { wave: "pulse", pulseWidth: 0.25, envelope: { ...DEFAULT_ENVELOPE } },
    effects: [],
    volume: -8,
    pan: 0,
  },
  {
    name: "Triangle Bass",
    color: "#36c98d",
    kind: "chiptune",
    chiptune: {
      wave: "triangle",
      envelope: { attack: 0.005, decay: 0.2, sustain: 0.9, release: 0.3 },
    },
    effects: [],
    volume: -6,
    pan: 0,
  },
  {
    name: "Saw Synth",
    color: "#ffa94d",
    kind: "chiptune",
    chiptune: { wave: "sawtooth", envelope: { ...DEFAULT_ENVELOPE } },
    effects: [],
    volume: -10,
    pan: 0,
  },
  {
    name: "Noise Drum",
    color: "#c0c4cc",
    kind: "chiptune",
    chiptune: {
      wave: "noise",
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.05 },
    },
    effects: [],
    volume: -6,
    pan: 0,
  },
];

export function instrumentFromPreset(preset: Omit<Instrument, "id">): Instrument {
  return {
    ...structuredClone(preset),
    id: id(),
  };
}

function oscillatorOptions(cfg: ChiptuneConfig): Partial<Tone.OmniOscillatorOptions> {
  if (cfg.wave === "pulse") {
    return { type: "pulse", width: cfg.pulseWidth ?? 0.5 };
  }
  // "noise" is handled by NoiseSynth, never reaching here.
  return { type: cfg.wave as "square" | "triangle" | "sawtooth" };
}

/** Build the shared effect → pan → volume tail used by every instrument. */
function buildChainTail(instrument: Instrument): {
  input: Tone.Gain;
  output: Tone.ToneAudioNode;
  dispose: () => void;
} {
  const input = new Tone.Gain(1);
  const nodes: Tone.ToneAudioNode[] = [input];
  for (const fx of instrument.effects) {
    if (!fx.enabled) continue;
    nodes.push(createEffectNode(fx));
  }
  const panner = new Tone.Panner(instrument.pan);
  const volume = new Tone.Volume(instrument.volume);
  nodes.push(panner, volume);

  for (let i = 0; i < nodes.length - 1; i++) {
    nodes[i].connect(nodes[i + 1]);
  }
  return {
    input,
    output: volume,
    dispose: () => nodes.forEach((n) => n.dispose()),
  };
}

class ChiptuneInstrument implements InstrumentNode {
  output: Tone.ToneAudioNode;
  private synth: Tone.PolySynth | Tone.NoiseSynth;
  private isNoise: boolean;
  private chainDispose: () => void;

  constructor(instrument: Instrument) {
    const cfg = instrument.chiptune!;
    const tail = buildChainTail(instrument);
    this.output = tail.output;
    this.chainDispose = tail.dispose;
    this.isNoise = cfg.wave === "noise";

    if (this.isNoise) {
      this.synth = new Tone.NoiseSynth({
        noise: { type: "white" },
        envelope: cfg.envelope,
      });
    } else {
      this.synth = new Tone.PolySynth(Tone.Synth, {
        oscillator: oscillatorOptions(cfg),
        envelope: cfg.envelope,
      });
    }
    this.synth.connect(tail.input);
  }

  triggerNote(midi: number, durationSec: number, time: number, velocity: number): void {
    if (this.isNoise) {
      (this.synth as Tone.NoiseSynth).triggerAttackRelease(durationSec, time, velocity);
    } else {
      (this.synth as Tone.PolySynth).triggerAttackRelease(
        midiToFreq(midi),
        durationSec,
        time,
        velocity,
      );
    }
  }

  triggerNow(midi: number, durationSec: number, velocity = 0.8): void {
    this.triggerNote(midi, durationSec, Tone.now(), velocity);
  }

  releaseAll(): void {
    if (!this.isNoise) (this.synth as Tone.PolySynth).releaseAll();
  }

  dispose(): void {
    this.synth.dispose();
    this.chainDispose();
  }
}

class SampleInstrument implements InstrumentNode {
  output: Tone.ToneAudioNode;
  private input: Tone.Gain;
  private chainDispose: () => void;
  private cache: SampleBufferCache;
  private active = new Set<Tone.ToneBufferSource>();

  constructor(instrument: Instrument) {
    const s = instrument.sample!;
    const tail = buildChainTail(instrument);
    this.output = tail.output;
    this.input = tail.input;
    this.chainDispose = tail.dispose;
    this.cache = new SampleBufferCache(s.buffer!, s.rootNote, s.tuningCents);
  }

  triggerNote(midi: number, _durationSec: number, time: number, velocity: number): void {
    const buffer = this.cache.bufferFor(midi);
    const src = new Tone.ToneBufferSource({
      url: buffer,
      onended: () => {
        this.active.delete(src);
        src.dispose();
      },
    });
    const gain = new Tone.Gain(velocity);
    src.connect(gain);
    gain.connect(this.input);
    this.active.add(src);
    src.start(time);
  }

  triggerNow(midi: number, durationSec: number, velocity = 0.8): void {
    this.triggerNote(midi, durationSec, Tone.now(), velocity);
  }

  releaseAll(): void {
    for (const src of this.active) {
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
    }
    this.active.clear();
  }

  dispose(): void {
    this.releaseAll();
    this.chainDispose();
  }
}

export function createInstrumentNode(instrument: Instrument): InstrumentNode {
  if (instrument.kind === "sample" && instrument.sample?.buffer) {
    return new SampleInstrument(instrument);
  }
  return new ChiptuneInstrument(instrument);
}
