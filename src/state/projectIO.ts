import * as Tone from "tone";
import type { Project } from "./types";
import { audioBufferToWav } from "../utils/wavEncoder";

// Sample audio is embedded as base64 WAV so projects round-trip in one JSON file.

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]);
    reader.readAsDataURL(blob);
  });
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export async function serializeProject(project: Project): Promise<string> {
  const instruments = await Promise.all(
    project.instruments.map(async (inst) => {
      if (inst.kind === "sample" && inst.sample?.buffer) {
        const b64 = await blobToBase64(audioBufferToWav(inst.sample.buffer));
        return { ...inst, sample: { ...inst.sample, buffer: null, bufferB64: b64 } };
      }
      return inst;
    }),
  );
  return JSON.stringify({ version: 1, ...project, instruments }, null, 2);
}

export async function deserializeProject(json: string): Promise<Project> {
  const raw = JSON.parse(json);
  const ctx = Tone.getContext().rawContext as unknown as AudioContext;
  const instruments = await Promise.all(
    (raw.instruments as Array<Record<string, unknown>>).map(async (inst) => {
      const sample = inst.sample as { bufferB64?: string } | undefined;
      if (inst.kind === "sample" && sample?.bufferB64) {
        const ab = base64ToArrayBuffer(sample.bufferB64);
        const buffer = await ctx.decodeAudioData(ab);
        const { bufferB64: _drop, ...rest } = sample;
        void _drop;
        return { ...inst, sample: { ...rest, buffer } };
      }
      return inst;
    }),
  );
  return { ...raw, instruments } as Project;
}
