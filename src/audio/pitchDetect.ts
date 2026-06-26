import { PitchDetector } from "pitchy";
import { freqToMidi } from "../utils/music";

export interface PitchResult {
  /** Detected fundamental frequency in Hz (0 if none found). */
  frequency: number;
  /** Nearest MIDI note. */
  midi: number;
  /** Detection clarity 0..1. */
  clarity: number;
}

/**
 * Detect the dominant pitch of an AudioBuffer by running pitchy over several
 * windows in the first portion of the sample and picking the clearest result.
 */
export function detectPitch(buffer: AudioBuffer): PitchResult {
  const data = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;

  const windowSize = 4096;
  if (data.length < windowSize) {
    return { frequency: 0, midi: 60, clarity: 0 };
  }

  const detector = PitchDetector.forFloat32Array(windowSize);
  detector.clarityThreshold = 0.6;

  // Sample windows across the first ~1.5s where pitched content usually lives.
  const maxStart = Math.min(data.length - windowSize, Math.floor(sampleRate * 1.5));
  const step = Math.max(windowSize >> 1, Math.floor(maxStart / 12) || windowSize);

  let best: PitchResult = { frequency: 0, midi: 60, clarity: 0 };
  for (let start = 0; start <= maxStart; start += step) {
    const window = data.subarray(start, start + windowSize);
    const [frequency, clarity] = detector.findPitch(window, sampleRate);
    if (frequency > 0 && clarity > best.clarity) {
      best = {
        frequency,
        clarity,
        midi: Math.round(freqToMidi(frequency)),
      };
    }
  }

  if (best.frequency === 0) best.midi = 60; // sensible default (C4)
  return best;
}
