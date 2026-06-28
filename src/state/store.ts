import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import type {
  Clip,
  Effect,
  EffectType,
  Instrument,
  Note,
  Pattern,
  Project,
  Track,
} from "./types";
import { engine } from "../audio/engine";
import {
  CHIPTUNE_PRESETS,
  instrumentFromPreset,
} from "../audio/instruments";
import { createEffect } from "../audio/effects";
import { id } from "../utils/id";
import type { ImportedMidi } from "../audio/midiImport";

export type EditScope = "this" | "all";

interface EditDialogState {
  patternName: string;
  refCount: number;
}

interface UIState {
  audioReady: boolean;
  isPlaying: boolean;
  playheadBeat: number;
  activePatternId: string;
  /** Clip whose pattern is open in the editor (null = pattern opened directly). */
  activeClipId: string | null;
  previewInstrumentId: string;
  selectedClipId: string | null;
  selectedTrackId: string | null;
  selectedInstrumentId: string;
  beatSnap: number; // beats
  timelineSnap: number; // beats
  editDialog: EditDialogState | null;
}

interface Actions {
  initAudio: () => Promise<void>;

  // project settings
  setBpm: (bpm: number) => void;
  setKey: (key: string) => void;
  setScale: (scale: Project["scale"]) => void;
  setTimeSignature: (ts: [number, number]) => void;
  setMasterVolume: (db: number) => void;
  renameProject: (name: string) => void;
  loadProject: (project: Project) => void;
  importMidi: (data: ImportedMidi) => void;

  // transport
  play: () => Promise<void>;
  stop: () => void;
  togglePlay: () => Promise<void>;
  setPlayhead: (beat: number) => void;

  // patterns
  addPattern: () => string;
  setActivePattern: (patternId: string, clipId?: string | null) => void;
  renamePattern: (patternId: string, name: string) => void;
  setPatternLength: (patternId: string, lengthBeats: number) => void;

  // notes (scope-aware via the active pattern/clip)
  addNote: (note: Omit<Note, "id">) => void;
  updateNote: (noteId: string, patch: Partial<Note>) => void;
  removeNote: (noteId: string) => void;
  resolveEditScope: (scope: EditScope) => void;
  cancelEditScope: () => void;

  // instruments
  addInstrumentFromPreset: (presetIndex: number) => string;
  removeInstrument: (instrumentId: string) => void;
  updateInstrument: (instrumentId: string, patch: Partial<Instrument>) => void;
  setPreviewInstrument: (instrumentId: string) => void;
  setSelectedInstrument: (instrumentId: string) => void;
  addCustomInstrument: (inst: Instrument) => void;
  auditionNote: (midi: number) => void;

  // instrument effects
  addEffect: (instrumentId: string, type: EffectType) => void;
  updateEffect: (instrumentId: string, effectId: string, params: Record<string, number>) => void;
  toggleEffect: (instrumentId: string, effectId: string) => void;
  removeEffect: (instrumentId: string, effectId: string) => void;

  // tracks
  addTrack: (instrumentId: string) => string;
  removeTrack: (trackId: string) => void;
  setTrackInstrument: (trackId: string, instrumentId: string) => void;
  toggleMute: (trackId: string) => void;
  toggleSolo: (trackId: string) => void;
  selectTrack: (trackId: string | null) => void;

  // clips
  addClip: (trackId: string, patternId: string, startBeat: number) => string;
  moveClip: (clipId: string, startBeat: number, trackId: string) => void;
  resizeClip: (clipId: string, lengthBeats: number) => void;
  removeClip: (clipId: string) => void;
  selectClip: (clipId: string | null) => void;
  openClip: (clipId: string) => void;
}

export type StoreState = { project: Project } & UIState & Actions;

// Pending note mutation awaiting an edit-scope decision (kept out of immer state).
let pendingMutation: ((pattern: Pattern) => void) | null = null;
// Patterns for which the user already chose "all" this session.
const resolvedAllScopes = new Set<string>();

function createDefaultProject(): Project {
  const instruments: Instrument[] = CHIPTUNE_PRESETS.map((p) => instrumentFromPreset(p));
  const pattern: Pattern = {
    id: id(),
    name: "Beat 1",
    lengthBeats: 8,
    notes: [],
  };
  const track: Track = {
    id: id(),
    instrumentId: instruments[0].id,
    name: instruments[0].name,
    muted: false,
    solo: false,
  };
  const clip: Clip = {
    id: id(),
    patternId: pattern.id,
    trackId: track.id,
    startBeat: 0,
    lengthBeats: pattern.lengthBeats,
  };
  return {
    id: id(),
    name: "Untitled Song",
    bpm: 120,
    key: "C",
    scale: "major",
    timeSignature: [4, 4],
    masterVolume: 0,
    instruments,
    patterns: [pattern],
    tracks: [track],
    clips: [clip],
  };
}

const defaultProject = createDefaultProject();

export const useStore = create<StoreState>()(
  immer((set, get) => ({
    project: defaultProject,

    audioReady: false,
    isPlaying: false,
    playheadBeat: 0,
    activePatternId: defaultProject.patterns[0].id,
    activeClipId: defaultProject.clips[0].id,
    previewInstrumentId: defaultProject.instruments[0].id,
    selectedClipId: null,
    selectedTrackId: defaultProject.tracks[0].id,
    selectedInstrumentId: defaultProject.instruments[0].id,
    beatSnap: 0.25,
    timelineSnap: 1,
    editDialog: null,

    initAudio: async () => {
      if (get().audioReady) return;
      await engine.ensureStarted();
      const { project } = get();
      engine.syncInstruments(project.instruments);
      engine.setBpm(project.bpm);
      engine.setMasterVolume(project.masterVolume);
      set((s) => {
        s.audioReady = true;
      });
    },

    setBpm: (bpm) => {
      set((s) => {
        s.project.bpm = bpm;
      });
      engine.setBpm(bpm);
    },
    setKey: (key) =>
      set((s) => {
        s.project.key = key;
      }),
    setScale: (scale) =>
      set((s) => {
        s.project.scale = scale;
      }),
    setTimeSignature: (ts) =>
      set((s) => {
        s.project.timeSignature = ts;
      }),
    setMasterVolume: (db) => {
      set((s) => {
        s.project.masterVolume = db;
      });
      engine.setMasterVolume(db);
    },
    renameProject: (name) =>
      set((s) => {
        s.project.name = name;
      }),
    loadProject: (project) => {
      get().stop();
      resolvedAllScopes.clear();
      set((s) => {
        s.project = project;
        s.activePatternId = project.patterns[0]?.id ?? "";
        s.activeClipId = null;
        s.previewInstrumentId = project.instruments[0]?.id ?? "";
        s.selectedInstrumentId = project.instruments[0]?.id ?? "";
        s.selectedTrackId = project.tracks[0]?.id ?? null;
        s.selectedClipId = null;
        s.playheadBeat = 0;
      });
      engine.syncInstruments(project.instruments);
      engine.setBpm(project.bpm);
      engine.setMasterVolume(project.masterVolume);
    },
    importMidi: (data) => {
      set((s) => {
        s.project.bpm = data.bpm;
        s.project.timeSignature = data.timeSignature;
        s.project.instruments.push(...data.instruments);
        s.project.tracks.push(...data.tracks);
        s.project.patterns.push(...data.patterns);
        s.project.clips.push(...data.clips);
        if (data.tracks[0]) {
          s.selectedTrackId = data.tracks[0].id;
          s.selectedInstrumentId = data.tracks[0].instrumentId;
          s.previewInstrumentId = data.tracks[0].instrumentId;
        }
        if (data.patterns[0]) {
          s.activePatternId = data.patterns[0].id;
          s.activeClipId = data.clips[0]?.id ?? null;
        }
      });
      engine.setBpm(data.bpm);
      engine.syncInstruments(get().project.instruments);
    },

    play: async () => {
      await get().initAudio();
      const { project, playheadBeat } = get();
      engine.play(project, playheadBeat);
      set((s) => {
        s.isPlaying = true;
      });
    },
    stop: () => {
      engine.stop();
      set((s) => {
        s.isPlaying = false;
        s.playheadBeat = 0;
      });
    },
    togglePlay: async () => {
      if (get().isPlaying) get().stop();
      else await get().play();
    },
    setPlayhead: (beat) =>
      set((s) => {
        s.playheadBeat = beat;
      }),

    addPattern: () => {
      const newId = id();
      set((s) => {
        const n = s.project.patterns.length + 1;
        s.project.patterns.push({
          id: newId,
          name: `Beat ${n}`,
          lengthBeats: 8,
          notes: [],
        });
        s.activePatternId = newId;
        s.activeClipId = null;
      });
      return newId;
    },
    setActivePattern: (patternId, clipId = null) =>
      set((s) => {
        s.activePatternId = patternId;
        s.activeClipId = clipId;
      }),
    renamePattern: (patternId, name) =>
      set((s) => {
        const p = s.project.patterns.find((p) => p.id === patternId);
        if (p) p.name = name;
      }),
    setPatternLength: (patternId, lengthBeats) =>
      set((s) => {
        const p = s.project.patterns.find((p) => p.id === patternId);
        if (p) p.lengthBeats = Math.max(1, lengthBeats);
      }),

    addNote: (note) => {
      applyScopedEdit(set, get, (pattern) => {
        pattern.notes.push({ ...note, id: id() });
      });
    },
    updateNote: (noteId, patch) => {
      applyScopedEdit(set, get, (pattern) => {
        const n = pattern.notes.find((n) => n.id === noteId);
        if (n) Object.assign(n, patch);
      });
    },
    removeNote: (noteId) => {
      applyScopedEdit(set, get, (pattern) => {
        const idx = pattern.notes.findIndex((n) => n.id === noteId);
        if (idx >= 0) pattern.notes.splice(idx, 1);
      });
    },
    resolveEditScope: (scope) => {
      const mutation = pendingMutation;
      pendingMutation = null;
      const { activePatternId, activeClipId } = get();
      if (!mutation) {
        set((s) => {
          s.editDialog = null;
        });
        return;
      }
      if (scope === "all") {
        resolvedAllScopes.add(activePatternId);
        set((s) => {
          const p = s.project.patterns.find((p) => p.id === activePatternId);
          if (p) mutation(p);
          s.editDialog = null;
        });
      } else {
        // Fork: clone pattern, repoint the active clip, edit the clone.
        const newId = id();
        set((s) => {
          const src = s.project.patterns.find((p) => p.id === activePatternId);
          if (!src) return;
          // Build a plain copy (src is an immer draft → not structured-cloneable).
          const clone: Pattern = {
            id: newId,
            name: `${src.name} (edit)`,
            lengthBeats: src.lengthBeats,
            notes: src.notes.map((n) => ({ ...n })),
          };
          mutation(clone); // apply the pending edit before it enters the draft
          s.project.patterns.push(clone);
          const clip = s.project.clips.find((c) => c.id === activeClipId);
          if (clip) clip.patternId = newId;
          s.activePatternId = newId;
          s.editDialog = null;
        });
      }
    },
    cancelEditScope: () => {
      pendingMutation = null;
      set((s) => {
        s.editDialog = null;
      });
    },

    addInstrumentFromPreset: (presetIndex) => {
      const inst = instrumentFromPreset(CHIPTUNE_PRESETS[presetIndex]);
      set((s) => {
        s.project.instruments.push(inst);
        s.selectedInstrumentId = inst.id;
      });
      engine.syncInstruments(get().project.instruments);
      return inst.id;
    },
    addCustomInstrument: (inst) => {
      set((s) => {
        s.project.instruments.push(inst);
        s.selectedInstrumentId = inst.id;
      });
      engine.rebuildInstrument(inst);
      engine.syncInstruments(get().project.instruments);
    },
    removeInstrument: (instrumentId) => {
      const { project } = get();
      if (project.instruments.length <= 1) return;
      if (project.tracks.some((t) => t.instrumentId === instrumentId)) return; // in use
      set((s) => {
        s.project.instruments = s.project.instruments.filter((i) => i.id !== instrumentId);
        if (s.selectedInstrumentId === instrumentId)
          s.selectedInstrumentId = s.project.instruments[0].id;
        if (s.previewInstrumentId === instrumentId)
          s.previewInstrumentId = s.project.instruments[0].id;
      });
      engine.syncInstruments(get().project.instruments);
    },
    updateInstrument: (instrumentId, patch) => {
      set((s) => {
        const inst = s.project.instruments.find((i) => i.id === instrumentId);
        if (inst) Object.assign(inst, patch);
      });
      const inst = get().project.instruments.find((i) => i.id === instrumentId);
      if (inst) engine.rebuildInstrument(inst);
    },
    setPreviewInstrument: (instrumentId) =>
      set((s) => {
        s.previewInstrumentId = instrumentId;
      }),
    setSelectedInstrument: (instrumentId) =>
      set((s) => {
        s.selectedInstrumentId = instrumentId;
      }),
    auditionNote: (midi) => {
      const { previewInstrumentId } = get();
      engine.auditionNote(previewInstrumentId, midi);
    },

    addEffect: (instrumentId, type) => {
      const effect = createEffect(type);
      mutateInstrument(set, get, instrumentId, (inst) => {
        inst.effects.push(effect);
      });
    },
    updateEffect: (instrumentId, effectId, params) => {
      mutateInstrument(set, get, instrumentId, (inst) => {
        const fx = inst.effects.find((e: Effect) => e.id === effectId);
        if (fx) fx.params = { ...fx.params, ...params };
      });
    },
    toggleEffect: (instrumentId, effectId) => {
      mutateInstrument(set, get, instrumentId, (inst) => {
        const fx = inst.effects.find((e: Effect) => e.id === effectId);
        if (fx) fx.enabled = !fx.enabled;
      });
    },
    removeEffect: (instrumentId, effectId) => {
      mutateInstrument(set, get, instrumentId, (inst) => {
        inst.effects = inst.effects.filter((e: Effect) => e.id !== effectId);
      });
    },

    addTrack: (instrumentId) => {
      const newId = id();
      set((s) => {
        const inst = s.project.instruments.find((i) => i.id === instrumentId);
        s.project.tracks.push({
          id: newId,
          instrumentId,
          name: inst?.name ?? "Track",
          muted: false,
          solo: false,
        });
        s.selectedTrackId = newId;
      });
      return newId;
    },
    removeTrack: (trackId) =>
      set((s) => {
        s.project.tracks = s.project.tracks.filter((t) => t.id !== trackId);
        s.project.clips = s.project.clips.filter((c) => c.trackId !== trackId);
        if (s.selectedTrackId === trackId) s.selectedTrackId = s.project.tracks[0]?.id ?? null;
      }),
    setTrackInstrument: (trackId, instrumentId) =>
      set((s) => {
        const t = s.project.tracks.find((t) => t.id === trackId);
        if (t) {
          t.instrumentId = instrumentId;
          const inst = s.project.instruments.find((i) => i.id === instrumentId);
          if (inst) t.name = inst.name;
        }
      }),
    toggleMute: (trackId) =>
      set((s) => {
        const t = s.project.tracks.find((t) => t.id === trackId);
        if (t) t.muted = !t.muted;
      }),
    toggleSolo: (trackId) =>
      set((s) => {
        const t = s.project.tracks.find((t) => t.id === trackId);
        if (t) t.solo = !t.solo;
      }),
    selectTrack: (trackId) =>
      set((s) => {
        s.selectedTrackId = trackId;
      }),

    addClip: (trackId, patternId, startBeat) => {
      const newId = id();
      set((s) => {
        const pattern = s.project.patterns.find((p) => p.id === patternId);
        s.project.clips.push({
          id: newId,
          patternId,
          trackId,
          startBeat,
          lengthBeats: pattern?.lengthBeats ?? 8,
        });
        s.selectedClipId = newId;
      });
      return newId;
    },
    moveClip: (clipId, startBeat, trackId) =>
      set((s) => {
        const c = s.project.clips.find((c) => c.id === clipId);
        if (c) {
          c.startBeat = Math.max(0, startBeat);
          c.trackId = trackId;
        }
      }),
    resizeClip: (clipId, lengthBeats) =>
      set((s) => {
        const c = s.project.clips.find((c) => c.id === clipId);
        if (c) c.lengthBeats = Math.max(1, lengthBeats);
      }),
    removeClip: (clipId) =>
      set((s) => {
        s.project.clips = s.project.clips.filter((c) => c.id !== clipId);
        if (s.selectedClipId === clipId) s.selectedClipId = null;
      }),
    selectClip: (clipId) =>
      set((s) => {
        s.selectedClipId = clipId;
      }),
    openClip: (clipId) => {
      const { project } = get();
      const clip = project.clips.find((c) => c.id === clipId);
      if (!clip) return;
      const track = project.tracks.find((t) => t.id === clip.trackId);
      set((s) => {
        s.activePatternId = clip.patternId;
        s.activeClipId = clipId;
        s.selectedClipId = clipId;
        if (track) s.previewInstrumentId = track.instrumentId;
      });
    },
  })),
);

type SetFn = (fn: (s: StoreState) => void) => void;
type GetFn = () => StoreState;

/** Apply a note mutation to the active pattern, prompting for scope if shared. */
function applyScopedEdit(set: SetFn, get: GetFn, mutation: (pattern: Pattern) => void): void {
  const { activePatternId, project } = get();
  const refCount = project.clips.filter((c) => c.patternId === activePatternId).length;
  if (refCount <= 1 || resolvedAllScopes.has(activePatternId)) {
    set((s) => {
      const p = s.project.patterns.find((p) => p.id === activePatternId);
      if (p) mutation(p);
    });
    return;
  }
  // Shared pattern referenced by multiple clips → ask the user.
  pendingMutation = mutation;
  const pattern = project.patterns.find((p) => p.id === activePatternId);
  set((s) => {
    s.editDialog = { patternName: pattern?.name ?? "beat", refCount };
  });
}

function mutateInstrument(
  set: SetFn,
  get: GetFn,
  instrumentId: string,
  fn: (inst: Instrument) => void,
): void {
  set((s) => {
    const inst = s.project.instruments.find((i) => i.id === instrumentId);
    if (inst) fn(inst);
  });
  const inst = get().project.instruments.find((i) => i.id === instrumentId);
  if (inst) engine.rebuildInstrument(inst);
}
