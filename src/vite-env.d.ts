/// <reference types="vite/client" />

declare module "soundtouchjs" {
  export class SoundTouch {
    pitch: number;
    pitchSemitones: number;
    rate: number;
    tempo: number;
  }
  export class WebAudioBufferSource {
    constructor(buffer: AudioBuffer);
  }
  export class SimpleFilter {
    constructor(source: WebAudioBufferSource, pipe: SoundTouch);
    sourcePosition: number;
    extract(target: Float32Array, numFrames: number): number;
  }
}
