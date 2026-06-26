// Music theory + unit conversion helpers.

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** MIDI note number -> scientific pitch name, e.g. 60 -> "C4". */
export function midiToName(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

/** Whether a MIDI note is a black key (sharp). */
export function isBlackKey(midi: number): boolean {
  const n = ((midi % 12) + 12) % 12;
  return n === 1 || n === 3 || n === 6 || n === 8 || n === 10;
}

/** MIDI note number -> frequency in Hz (A4 = 440). */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Frequency in Hz -> nearest MIDI note number (float). */
export function freqToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

/** Beats -> seconds at a given BPM. */
export function beatsToSeconds(beats: number, bpm: number): number {
  return (beats / bpm) * 60;
}

/** Seconds -> beats at a given BPM. */
export function secondsToBeats(seconds: number, bpm: number): number {
  return (seconds / 60) * bpm;
}

/** Clamp helper. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Snap a beat value to the given grid resolution (in beats). */
export function snapBeat(beat: number, resolution: number): number {
  if (resolution <= 0) return beat;
  return Math.round(beat / resolution) * resolution;
}

/** Snap down to the grid line at-or-before `beat` (the cell containing the cursor). */
export function snapBeatFloor(beat: number, resolution: number): number {
  if (resolution <= 0) return beat;
  return Math.floor(beat / resolution) * resolution;
}

/** Round `value` up to the nearest multiple of `multiple` (minimum one multiple). */
export function roundUpToMultiple(value: number, multiple: number): number {
  if (multiple <= 0) return value;
  const r = Math.ceil(value / multiple) * multiple;
  return r <= 0 ? multiple : r;
}

export const MUSICAL_KEYS = [
  "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
] as const;

export const SCALES = ["major", "minor", "chromatic"] as const;
export type ScaleName = (typeof SCALES)[number];

const SCALE_INTERVALS: Record<ScaleName, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

/** Whether a MIDI note belongs to the given key + scale (used to highlight rows). */
export function isInScale(midi: number, key: string, scale: ScaleName): boolean {
  const root = MUSICAL_KEYS.indexOf(key as (typeof MUSICAL_KEYS)[number]);
  if (root < 0) return true;
  const degree = (((midi - root) % 12) + 12) % 12;
  return SCALE_INTERVALS[scale].includes(degree);
}
