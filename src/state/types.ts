import type { ScaleName } from "../utils/music";

/** ADSR envelope shared by chiptune synths. */
export interface ADSR {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

export type ChiptuneWave = "square" | "triangle" | "sawtooth" | "pulse" | "noise";

export interface ChiptuneConfig {
  wave: ChiptuneWave;
  envelope: ADSR;
  /** Pulse-width for the "pulse" wave (0..1), ignored otherwise. */
  pulseWidth?: number;
}

export interface SampleConfig {
  /** Decoded audio (runtime only; not persisted in JSON save). */
  buffer: AudioBuffer | null;
  /** Original file name, kept for display + re-import. */
  fileName: string;
  /** Detected/!chosen root MIDI note the sample plays at its natural pitch. */
  rootNote: number;
  /** Fine tuning in cents applied on top of rootNote. */
  tuningCents: number;
  /** Detection confidence 0..1 (from pitchy clarity), for UI display. */
  clarity: number;
}

export type EffectType = "reverb" | "delay" | "distortion" | "eq3";

export interface Effect {
  id: string;
  type: EffectType;
  enabled: boolean;
  /** Free-form parameter bag; shape depends on `type` (see audio/effects.ts). */
  params: Record<string, number>;
}

export type InstrumentKind = "chiptune" | "sample";

export interface Instrument {
  id: string;
  name: string;
  /** Hex color used to tint notes/clips that play through this instrument. */
  color: string;
  kind: InstrumentKind;
  chiptune?: ChiptuneConfig;
  sample?: SampleConfig;
  effects: Effect[];
  /** Volume in dB (-60..6). */
  volume: number;
  /** Stereo pan -1..1. */
  pan: number;
}

/** A single note inside a pattern. Times are in beats relative to pattern start. */
export interface Note {
  id: string;
  midi: number;
  startBeat: number;
  durationBeats: number;
  velocity: number; // 0..1
}

/** A "beat" — an instrument-agnostic pattern of notes. */
export interface Pattern {
  id: string;
  name: string;
  lengthBeats: number;
  notes: Note[];
}

/** A timeline track. Each track plays through exactly one instrument. */
export interface Track {
  id: string;
  instrumentId: string;
  name: string;
  muted: boolean;
  solo: boolean;
}

/** A placement of a pattern on a track at a point in time. */
export interface Clip {
  id: string;
  patternId: string;
  trackId: string;
  startBeat: number;
  lengthBeats: number;
}

export interface Project {
  id: string;
  name: string;
  bpm: number;
  key: string;
  scale: ScaleName;
  timeSignature: [number, number];
  masterVolume: number; // dB
  instruments: Instrument[];
  patterns: Pattern[];
  tracks: Track[];
  clips: Clip[];
}
