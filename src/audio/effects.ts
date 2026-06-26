import * as Tone from "tone";
import type { Effect, EffectType } from "../state/types";
import { id } from "../utils/id";

/** Default parameters for each effect type. */
export const EFFECT_DEFAULTS: Record<EffectType, Record<string, number>> = {
  reverb: { decay: 2.5, wet: 0.3 },
  delay: { delayTime: 0.25, feedback: 0.3, wet: 0.3 },
  distortion: { amount: 0.4, wet: 0.5 },
  eq3: { low: 0, mid: 0, high: 0 },
};

export const EFFECT_LABELS: Record<EffectType, string> = {
  reverb: "Reverb",
  delay: "Delay",
  distortion: "Distortion",
  eq3: "EQ (3-band)",
};

/** Parameter UI metadata: [min, max, step, label]. */
export const EFFECT_PARAM_META: Record<EffectType, Record<string, [number, number, number, string]>> = {
  reverb: {
    decay: [0.1, 10, 0.1, "Decay (s)"],
    wet: [0, 1, 0.01, "Mix"],
  },
  delay: {
    delayTime: [0.01, 1, 0.01, "Time (s)"],
    feedback: [0, 0.95, 0.01, "Feedback"],
    wet: [0, 1, 0.01, "Mix"],
  },
  distortion: {
    amount: [0, 1, 0.01, "Drive"],
    wet: [0, 1, 0.01, "Mix"],
  },
  eq3: {
    low: [-24, 12, 0.5, "Low (dB)"],
    mid: [-24, 12, 0.5, "Mid (dB)"],
    high: [-24, 12, 0.5, "High (dB)"],
  },
};

export function createEffect(type: EffectType): Effect {
  return {
    id: id(),
    type,
    enabled: true,
    params: { ...EFFECT_DEFAULTS[type] },
  };
}

/** Build a live Tone effect node from an Effect descriptor. */
export function createEffectNode(effect: Effect): Tone.ToneAudioNode {
  const p = effect.params;
  switch (effect.type) {
    case "reverb":
      return new Tone.Reverb({ decay: p.decay, wet: p.wet });
    case "delay":
      return new Tone.FeedbackDelay({
        delayTime: p.delayTime,
        feedback: p.feedback,
        wet: p.wet,
      });
    case "distortion":
      return new Tone.Distortion({ distortion: p.amount, wet: p.wet });
    case "eq3":
      return new Tone.EQ3({ low: p.low, mid: p.mid, high: p.high });
  }
}
