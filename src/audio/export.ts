import * as Tone from "tone";
import { Midi } from "@tonejs/midi";
import lamejs from "@breezystack/lamejs";
import type { Project } from "../state/types";
import { createInstrumentNode } from "./instruments";
import { audioBufferToWav } from "../utils/wavEncoder";
import { beatsToSeconds } from "../utils/music";

const TAIL_SECONDS = 2; // let reverb/release ring out

function songEndBeat(project: Project): number {
  return project.clips.reduce((m, c) => Math.max(m, c.startBeat + c.lengthBeats), 0);
}

/** Offline-render the whole arrangement to a single AudioBuffer. */
export async function renderProjectToBuffer(project: Project): Promise<AudioBuffer> {
  const endBeat = songEndBeat(project);
  if (endBeat <= 0) throw new Error("Nothing to export — add some clips first.");
  const duration = beatsToSeconds(endBeat, project.bpm) + TAIL_SECONDS;

  const patterns = new Map(project.patterns.map((p) => [p.id, p]));
  const tracks = new Map(project.tracks.map((t) => [t.id, t]));
  const anySolo = project.tracks.some((t) => t.solo);

  const rendered = await Tone.Offline(({ transport }) => {
    transport.bpm.value = project.bpm;
    const nodes = new Map(
      project.instruments.map((inst) => {
        const node = createInstrumentNode(inst);
        node.output.toDestination();
        return [inst.id, node];
      }),
    );

    for (const clip of project.clips) {
      const track = tracks.get(clip.trackId);
      if (!track || track.muted || (anySolo && !track.solo)) continue;
      const pattern = patterns.get(clip.patternId);
      if (!pattern) continue;
      const node = nodes.get(track.instrumentId);
      if (!node) continue;
      for (const note of pattern.notes) {
        if (note.startBeat >= clip.lengthBeats) continue;
        const absBeat = clip.startBeat + note.startBeat;
        const durBeats = Math.min(note.durationBeats, clip.lengthBeats - note.startBeat);
        transport.scheduleOnce((time) => {
          node.triggerNote(note.midi, beatsToSeconds(durBeats, project.bpm), time, note.velocity);
        }, beatsToSeconds(absBeat, project.bpm));
      }
    }
    transport.start(0);
  }, duration, 2);

  return rendered.get() as AudioBuffer;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportWav(project: Project): Promise<void> {
  const buffer = await renderProjectToBuffer(project);
  triggerDownload(audioBufferToWav(buffer), `${safeName(project.name)}.wav`);
}

export async function exportMp3(project: Project): Promise<void> {
  const buffer = await renderProjectToBuffer(project);
  const channels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const encoder = new lamejs.Mp3Encoder(channels, sampleRate, 192);

  const left = floatToInt16(buffer.getChannelData(0));
  const right = channels > 1 ? floatToInt16(buffer.getChannelData(1)) : left;

  const blockSize = 1152;
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < left.length; i += blockSize) {
    const l = left.subarray(i, i + blockSize);
    const r = right.subarray(i, i + blockSize);
    const mp3 = channels > 1 ? encoder.encodeBuffer(l, r) : encoder.encodeBuffer(l);
    if (mp3.length > 0) chunks.push(new Uint8Array(mp3));
  }
  const end = encoder.flush();
  if (end.length > 0) chunks.push(new Uint8Array(end));

  triggerDownload(new Blob(chunks as BlobPart[], { type: "audio/mpeg" }), `${safeName(project.name)}.mp3`);
}

export function exportMidi(project: Project): void {
  const midi = new Midi();
  midi.header.setTempo(project.bpm);
  const [num, den] = project.timeSignature;
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [num, den] });

  const patterns = new Map(project.patterns.map((p) => [p.id, p]));

  for (const track of project.tracks) {
    const inst = project.instruments.find((i) => i.id === track.instrumentId);
    const mtrack = midi.addTrack();
    mtrack.name = track.name || inst?.name || "Track";
    for (const clip of project.clips.filter((c) => c.trackId === track.id)) {
      const pattern = patterns.get(clip.patternId);
      if (!pattern) continue;
      for (const note of pattern.notes) {
        if (note.startBeat >= clip.lengthBeats) continue;
        const absBeat = clip.startBeat + note.startBeat;
        const durBeats = Math.min(note.durationBeats, clip.lengthBeats - note.startBeat);
        mtrack.addNote({
          midi: note.midi,
          time: beatsToSeconds(absBeat, project.bpm),
          duration: beatsToSeconds(durBeats, project.bpm),
          velocity: note.velocity,
        });
      }
    }
  }

  triggerDownload(
    new Blob([midi.toArray() as BlobPart], { type: "audio/midi" }),
    `${safeName(project.name)}.mid`,
  );
}

function floatToInt16(data: Float32Array): Int16Array {
  const out = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const s = Math.max(-1, Math.min(1, data[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function safeName(name: string): string {
  return name.replace(/[^a-z0-9-_ ]/gi, "").trim() || "leitmotif-song";
}
