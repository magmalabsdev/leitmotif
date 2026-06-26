import * as Tone from "tone";
import type { Instrument, Project } from "../state/types";
import { createInstrumentNode, type InstrumentNode } from "./instruments";
import { beatsToSeconds } from "../utils/music";

/**
 * Imperative audio engine. The store drives it: it keeps a live Tone node per
 * instrument, schedules clip/pattern notes onto the Transport, and reports the
 * playhead position.
 */
class AudioEngine {
  private started = false;
  private master: Tone.Volume | null = null;
  private nodes = new Map<string, InstrumentNode>();
  private scheduledIds: number[] = [];
  private endBeat = 0;

  /** Must be called from a user gesture before any sound is produced. */
  async ensureStarted(): Promise<void> {
    if (this.started) return;
    await Tone.start();
    this.master = new Tone.Volume(0).toDestination();
    this.started = true;
  }

  get isStarted(): boolean {
    return this.started;
  }

  setMasterVolume(db: number): void {
    if (this.master) this.master.volume.value = db;
  }

  setBpm(bpm: number): void {
    Tone.getTransport().bpm.value = bpm;
  }

  /** Reconcile live instrument nodes with the project's instrument list. */
  syncInstruments(instruments: Instrument[]): void {
    if (!this.started || !this.master) return;
    const seen = new Set<string>();
    for (const inst of instruments) {
      seen.add(inst.id);
      if (!this.nodes.has(inst.id)) {
        const node = createInstrumentNode(inst);
        node.output.connect(this.master);
        this.nodes.set(inst.id, node);
      }
    }
    for (const [id, node] of this.nodes) {
      if (!seen.has(id)) {
        node.dispose();
        this.nodes.delete(id);
      }
    }
  }

  /** Rebuild a single instrument's node (after param/effect edits). */
  rebuildInstrument(inst: Instrument): void {
    if (!this.started || !this.master) return;
    this.nodes.get(inst.id)?.dispose();
    const node = createInstrumentNode(inst);
    node.output.connect(this.master);
    this.nodes.set(inst.id, node);
  }

  getNode(instrumentId: string): InstrumentNode | undefined {
    return this.nodes.get(instrumentId);
  }

  /** Audition a single note immediately (piano roll / side piano). */
  auditionNote(instrumentId: string, midi: number, durationSec = 0.4): void {
    this.nodes.get(instrumentId)?.triggerNow(midi, durationSec);
  }

  /** Schedule the whole arrangement and start playback from `fromBeat`. */
  play(project: Project, fromBeat = 0): void {
    if (!this.started) return;
    const transport = Tone.getTransport();
    this.clearSchedule();
    transport.bpm.value = project.bpm;

    const patterns = new Map(project.patterns.map((p) => [p.id, p]));
    const tracks = new Map(project.tracks.map((t) => [t.id, t]));
    const anySolo = project.tracks.some((t) => t.solo);

    let endBeat = 0;
    for (const clip of project.clips) {
      const track = tracks.get(clip.trackId);
      if (!track) continue;
      if (track.muted) continue;
      if (anySolo && !track.solo) continue;
      const pattern = patterns.get(clip.patternId);
      if (!pattern) continue;

      const instrumentId = track.instrumentId;
      for (const note of pattern.notes) {
        // Notes past the clip's length are clipped out.
        if (note.startBeat >= clip.lengthBeats) continue;
        const absBeat = clip.startBeat + note.startBeat;
        const maxDur = clip.lengthBeats - note.startBeat;
        const durBeats = Math.min(note.durationBeats, maxDur);
        const startSec = beatsToSeconds(absBeat, project.bpm);
        const durSec = beatsToSeconds(durBeats, project.bpm);
        const midi = note.midi;
        const vel = note.velocity;
        const sid = transport.scheduleOnce((time) => {
          this.nodes.get(instrumentId)?.triggerNote(midi, durSec, time, vel);
        }, startSec);
        this.scheduledIds.push(sid);
      }
      endBeat = Math.max(endBeat, clip.startBeat + clip.lengthBeats);
    }

    this.endBeat = endBeat;
    if (endBeat > 0) {
      const endSid = transport.scheduleOnce(() => this.stop(), beatsToSeconds(endBeat, project.bpm) + 0.05);
      this.scheduledIds.push(endSid);
    }

    transport.seconds = beatsToSeconds(fromBeat, project.bpm);
    transport.start();
  }

  stop(): void {
    if (!this.started) return;
    const transport = Tone.getTransport();
    transport.stop();
    this.clearSchedule();
    for (const node of this.nodes.values()) node.releaseAll();
  }

  pause(): void {
    if (!this.started) return;
    Tone.getTransport().pause();
    for (const node of this.nodes.values()) node.releaseAll();
  }

  get isPlaying(): boolean {
    return this.started && Tone.getTransport().state === "started";
  }

  /** Current playhead position in beats. */
  getPositionBeats(bpm: number): number {
    if (!this.started) return 0;
    return (Tone.getTransport().seconds / 60) * bpm;
  }

  get songEndBeat(): number {
    return this.endBeat;
  }

  private clearSchedule(): void {
    const transport = Tone.getTransport();
    for (const sid of this.scheduledIds) transport.clear(sid);
    this.scheduledIds = [];
  }
}

export const engine = new AudioEngine();
