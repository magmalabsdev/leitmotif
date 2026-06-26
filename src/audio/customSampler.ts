import * as Tone from "tone";
import { SoundTouch, SimpleFilter, WebAudioBufferSource } from "soundtouchjs";

/**
 * Pitch-shift an AudioBuffer by `semitones` while PRESERVING its length
 * (time-stretch / phase-vocoder style via the SoundTouch algorithm).
 *
 * Output is always a stereo buffer the same length as the input.
 */
export function pitchShiftBuffer(buffer: AudioBuffer, semitones: number): AudioBuffer {
  const ctx = Tone.getContext().rawContext;
  const length = buffer.length;

  if (Math.abs(semitones) < 1e-4) {
    // No shift needed — return a faithful (stereo) copy.
    const out = ctx.createBuffer(2, length, buffer.sampleRate);
    const l = buffer.getChannelData(0);
    const r = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : l;
    out.copyToChannel(l.slice(), 0);
    out.copyToChannel(r.slice(), 1);
    return out;
  }

  const st = new SoundTouch();
  st.pitchSemitones = semitones; // tempo stays at 1 → duration is preserved
  const source = new WebAudioBufferSource(buffer);
  const filter = new SimpleFilter(source, st);

  const out = ctx.createBuffer(2, length, buffer.sampleRate);
  const left = out.getChannelData(0);
  const right = out.getChannelData(1);

  const BLOCK = 4096;
  const interleaved = new Float32Array(BLOCK * 2);
  let writePos = 0;
  let extracted = filter.extract(interleaved, BLOCK);
  while (extracted > 0 && writePos < length) {
    const frames = Math.min(extracted, length - writePos);
    for (let i = 0; i < frames; i++) {
      left[writePos + i] = interleaved[i * 2];
      right[writePos + i] = interleaved[i * 2 + 1];
    }
    writePos += extracted;
    extracted = filter.extract(interleaved, BLOCK);
  }
  return out;
}

/**
 * Holds a source sample and lazily produces length-preserving, pitch-shifted
 * buffers per MIDI note, cached so the (expensive) SoundTouch render only runs
 * once per pitch.
 */
export class SampleBufferCache {
  private cache = new Map<number, AudioBuffer>();

  constructor(
    public source: AudioBuffer,
    public rootNote: number,
    public tuningCents: number,
  ) {}

  /** Buffer for a given MIDI note, pitch-shifted to preserve length. */
  bufferFor(midi: number): AudioBuffer {
    const cached = this.cache.get(midi);
    if (cached) return cached;
    const semitones = midi - this.rootNote + this.tuningCents / 100;
    const shifted = pitchShiftBuffer(this.source, semitones);
    this.cache.set(midi, shifted);
    return shifted;
  }

  /** Invalidate everything (e.g. tuning changed). */
  clear(): void {
    this.cache.clear();
  }
}
