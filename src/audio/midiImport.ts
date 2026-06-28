import { Midi } from "@tonejs/midi";
import type { Clip, Instrument, Note, Pattern, Track } from "../state/types";
import { id } from "../utils/id";
import { CHIPTUNE_PRESETS, instrumentFromPreset } from "./instruments";

export interface ImportedMidi {
  bpm: number;
  timeSignature: [number, number];
  instruments: Instrument[];
  tracks: Track[];
  patterns: Pattern[];
  clips: Clip[];
}

/** Parse a .mid/.midi file into new instruments/tracks/patterns/clips (one track per MIDI track). */
export async function parseMidiFile(file: File): Promise<ImportedMidi> {
  const arrayBuffer = await file.arrayBuffer();
  const midi = new Midi(arrayBuffer);

  const bpm = Math.round(midi.header.tempos[0]?.bpm ?? 120);
  const ts = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4];
  const beatsPerSecond = bpm / 60;

  const instruments: Instrument[] = [];
  const tracks: Track[] = [];
  const patterns: Pattern[] = [];
  const clips: Clip[] = [];

  const midiTracks = midi.tracks.filter((t) => t.notes.length > 0);
  midiTracks.forEach((mtrack, i) => {
    const preset = CHIPTUNE_PRESETS[i % CHIPTUNE_PRESETS.length];
    const inst = instrumentFromPreset(preset);
    inst.name = mtrack.name || `${preset.name} (MIDI)`;
    instruments.push(inst);

    const notes: Note[] = mtrack.notes.map((n) => ({
      id: id(),
      midi: n.midi,
      startBeat: n.time * beatsPerSecond,
      durationBeats: Math.max(0.125, n.duration * beatsPerSecond),
      velocity: n.velocity,
    }));
    const lengthBeats = Math.max(
      1,
      Math.ceil(notes.reduce((m, n) => Math.max(m, n.startBeat + n.durationBeats), 0)),
    );

    const pattern: Pattern = {
      id: id(),
      name: mtrack.name || `Imported ${i + 1}`,
      lengthBeats,
      notes,
    };
    patterns.push(pattern);

    const track: Track = {
      id: id(),
      instrumentId: inst.id,
      name: inst.name,
      muted: false,
      solo: false,
    };
    tracks.push(track);

    clips.push({
      id: id(),
      patternId: pattern.id,
      trackId: track.id,
      startBeat: 0,
      lengthBeats,
    });
  });

  return { bpm, timeSignature: ts as [number, number], instruments, tracks, patterns, clips };
}
