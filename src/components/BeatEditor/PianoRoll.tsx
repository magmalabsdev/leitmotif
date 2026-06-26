import { useEffect, useRef, useState, useCallback } from "react";
import { useStore } from "../../state/store";
import type { Note } from "../../state/types";
import {
  isBlackKey,
  isInScale,
  midiToName,
  snapBeat,
  snapBeatFloor,
  roundUpToMultiple,
  clamp,
} from "../../utils/music";

const LOW = 36; // C2
const HIGH = 96; // C7
const ROWS = HIGH - LOW + 1;
const ROW_H = 18;
const BEAT_W = 56;
const KEY_W = 64;
const EDGE = 7; // px resize zone at note's right edge
const EXTRA_BARS = 16; // scroll buffer rendered past the current measure-aligned end

type DragMode = "create" | "move" | "resize" | null;

interface DragState {
  mode: DragMode;
  noteId: string;
  grabBeatOffset: number; // beat offset within note where grabbed
  origMidi: number;
}

export function PianoRoll() {
  const gridRef = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const lastDurRef = useRef(1);
  const lastAuditionRef = useRef(-1);

  const project = useStore((s) => s.project);
  const activePatternId = useStore((s) => s.activePatternId);
  const beatSnap = useStore((s) => s.beatSnap);
  const previewInstrumentId = useStore((s) => s.previewInstrumentId);
  const playheadBeat = useStore((s) => s.playheadBeat);
  const isPlaying = useStore((s) => s.isPlaying);
  const activeClipId = useStore((s) => s.activeClipId);

  const addNote = useStore((s) => s.addNote);
  const updateNote = useStore((s) => s.updateNote);
  const removeNote = useStore((s) => s.removeNote);
  const setPatternLength = useStore((s) => s.setPatternLength);
  const audition = useStore((s) => s.auditionNote);

  const pattern = project.patterns.find((p) => p.id === activePatternId);
  const color =
    project.instruments.find((i) => i.id === previewInstrumentId)?.color ?? "#4f8cff";

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  // Live draft used while dragging so we don't spam the store / scope dialog.
  const [draft, setDraft] = useState<Note | null>(null);
  const [cursorStyle, setCursorStyle] = useState("crosshair");

  const lengthBeats = pattern?.lengthBeats ?? 8;
  const beatsPerBar = project.timeSignature[0];
  // Where the beat actually loops — always quantized to a full measure.
  const patternEndBeats = roundUpToMultiple(lengthBeats, beatsPerBar);
  // Render well past that point so the editor feels endlessly scrollable.
  const gridBeats = patternEndBeats + EXTRA_BARS * beatsPerBar;
  const gridW = gridBeats * BEAT_W;
  const totalH = ROWS * ROW_H;

  // ---- effective notes (pattern notes with draft override) ----
  const notes: Note[] = pattern
    ? draft
      ? pattern.notes.some((n) => n.id === draft.id)
        ? pattern.notes.map((n) => (n.id === draft.id ? draft : n))
        : [...pattern.notes, draft]
      : pattern.notes
    : [];

  // ---- draw grid + notes ----
  const drawGrid = useCallback(() => {
    const canvas = gridRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = gridW * dpr;
    canvas.height = totalH * dpr;
    canvas.style.width = `${gridW}px`;
    canvas.style.height = `${totalH}px`;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // row backgrounds
    for (let r = 0; r < ROWS; r++) {
      const midi = HIGH - r;
      const inScale = isInScale(midi, project.key, project.scale);
      ctx.fillStyle = isBlackKey(midi) ? "#1a1d25" : "#20242e";
      if (!inScale) ctx.fillStyle = isBlackKey(midi) ? "#171920" : "#1b1e26";
      ctx.fillRect(0, r * ROW_H, gridW, ROW_H);
    }

    // horizontal lines (octave boundaries stronger)
    for (let r = 0; r <= ROWS; r++) {
      const midi = HIGH - r;
      ctx.strokeStyle = midi % 12 === 0 ? "#3a4254" : "#262b36";
      ctx.beginPath();
      ctx.moveTo(0, r * ROW_H + 0.5);
      ctx.lineTo(gridW, r * ROW_H + 0.5);
      ctx.stroke();
    }

    // vertical lines
    const subdiv = Math.max(beatSnap, 0.25);
    for (let b = 0; b <= gridBeats + 0.0001; b += subdiv) {
      const x = b * BEAT_W;
      const isBeat = Math.abs(b - Math.round(b)) < 1e-6;
      const isBar = Math.abs(b % beatsPerBar) < 1e-6;
      ctx.strokeStyle = isBar ? "#46506a" : isBeat ? "#333b4c" : "#262b36";
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, totalH);
      ctx.stroke();
    }

    // red bar — where the beat loops back (always a full measure)
    {
      const x = patternEndBeats * BEAT_W;
      ctx.strokeStyle = "#ff4d4d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 1, 0);
      ctx.lineTo(x + 1, totalH);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // notes
    for (const n of notes) {
      const x = n.startBeat * BEAT_W;
      const w = Math.max(3, n.durationBeats * BEAT_W);
      const y = (HIGH - n.midi) * ROW_H;
      const selected = n.id === selectedNoteId;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.35 + 0.55 * n.velocity;
      roundRect(ctx, x + 1, y + 1, w - 2, ROW_H - 2, 3);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = selected ? "#ffffff" : "rgba(0,0,0,0.45)";
      ctx.lineWidth = selected ? 2 : 1;
      roundRect(ctx, x + 1, y + 1, w - 2, ROW_H - 2, 3);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // playhead (only if active clip is currently sounding)
    if (isPlaying && activeClipId) {
      const clip = project.clips.find((c) => c.id === activeClipId);
      if (clip) {
        const local = playheadBeat - clip.startBeat;
        if (local >= 0 && local <= patternEndBeats) {
          const x = local * BEAT_W;
          ctx.strokeStyle = "#ff7ad9";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, totalH);
          ctx.stroke();
          ctx.lineWidth = 1;
        }
      }
    }
  }, [
    notes,
    gridW,
    gridBeats,
    totalH,
    patternEndBeats,
    beatsPerBar,
    beatSnap,
    color,
    selectedNoteId,
    project.key,
    project.scale,
    project.clips,
    isPlaying,
    activeClipId,
    playheadBeat,
  ]);

  const drawKeys = useCallback(() => {
    const canvas = keysRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = KEY_W * dpr;
    canvas.height = totalH * dpr;
    canvas.style.width = `${KEY_W}px`;
    canvas.style.height = `${totalH}px`;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#11131a";
    ctx.fillRect(0, 0, KEY_W, totalH);
    for (let r = 0; r < ROWS; r++) {
      const midi = HIGH - r;
      const y = r * ROW_H;
      const black = isBlackKey(midi);
      ctx.fillStyle = black ? "#1c1f28" : "#dfe3ec";
      ctx.fillRect(0, y, KEY_W, ROW_H);
      ctx.strokeStyle = "#0c0e13";
      ctx.strokeRect(0, y + 0.5, KEY_W, ROW_H);
      ctx.fillStyle = midi % 12 === 0 ? (black ? "#9fb4ff" : "#2c3550") : black ? "#7b8298" : "#46506a";
      ctx.font = midi % 12 === 0 ? "bold 9px Inter, sans-serif" : "9px Inter, sans-serif";
      ctx.fillText(midiToName(midi), 6, y + ROW_H - 5);
    }
  }, [totalH]);

  useEffect(() => drawGrid(), [drawGrid]);
  useEffect(() => drawKeys(), [drawKeys]);

  // ---- pointer interaction ----
  const localCoords = (e: React.PointerEvent) => {
    const rect = gridRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return { beat: x / BEAT_W, midi: HIGH - Math.floor(y / ROW_H) };
  };

  const noteAt = (beat: number, midi: number): { note: Note; atEdge: boolean } | null => {
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      if (n.midi !== midi) continue;
      if (beat >= n.startBeat && beat <= n.startBeat + n.durationBeats) {
        const edgeBeat = n.startBeat + n.durationBeats;
        const atEdge = (edgeBeat - beat) * BEAT_W <= EDGE;
        return { note: n, atEdge };
      }
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!pattern) return;
    if (e.button === 2) return; // context menu handles delete
    gridRef.current!.setPointerCapture(e.pointerId);
    const { beat, midi } = localCoords(e);
    const hit = noteAt(beat, midi);

    if (hit) {
      setSelectedNoteId(hit.note.id);
      if (hit.atEdge) {
        dragRef.current = {
          mode: "resize",
          noteId: hit.note.id,
          grabBeatOffset: 0,
          origMidi: hit.note.midi,
        };
        setDraft({ ...hit.note });
      } else {
        dragRef.current = {
          mode: "move",
          noteId: hit.note.id,
          grabBeatOffset: beat - hit.note.startBeat,
          origMidi: hit.note.midi,
        };
        setDraft({ ...hit.note });
      }
      return;
    }

    // create — snap to the grid cell at/before the cursor, so the note
    // lands under the click rather than appearing to jump to the right.
    const startBeat = clamp(snapBeatFloor(beat, beatSnap), 0, gridBeats - beatSnap);
    const m = clamp(midi, LOW, HIGH);
    const newNote: Note = {
      id: `draft-${Date.now()}`,
      midi: m,
      startBeat,
      durationBeats: lastDurRef.current,
      velocity: 0.8,
    };
    audition(m);
    lastAuditionRef.current = m;
    dragRef.current = {
      mode: "create",
      noteId: newNote.id,
      grabBeatOffset: 0,
      origMidi: m,
    };
    setDraft(newNote);
    setCursorStyle("crosshair");
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const { beat, midi } = localCoords(e);

    if (!d || !draft) {
      // Hover only: reflect what a click here would do.
      const hit = noteAt(beat, midi);
      setCursorStyle(hit ? (hit.atEdge ? "ew-resize" : "grab") : "crosshair");
      return;
    }

    if (d.mode === "move") {
      const newStart = clamp(
        snapBeatFloor(beat - d.grabBeatOffset, beatSnap),
        0,
        gridBeats - draft.durationBeats,
      );
      const newMidi = clamp(midi, LOW, HIGH);
      if (newMidi !== lastAuditionRef.current) {
        audition(newMidi);
        lastAuditionRef.current = newMidi;
      }
      setDraft({ ...draft, startBeat: newStart, midi: newMidi });
      setCursorStyle("grabbing");
    } else if (d.mode === "resize" || d.mode === "create") {
      const end = clamp(snapBeat(beat, beatSnap), draft.startBeat + beatSnap, gridBeats);
      const dur = Math.max(beatSnap, end - draft.startBeat);
      setDraft({ ...draft, durationBeats: dur });
      setCursorStyle(d.mode === "resize" ? "ew-resize" : "crosshair");
    }
  };

  const onPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    lastAuditionRef.current = -1;
    if (!d || !draft) {
      setDraft(null);
      return;
    }
    // Auto-extend the beat (quantized to a full measure) if this note now
    // reaches past its current end, so the editor keeps scrolling outward.
    const requiredEnd = draft.startBeat + draft.durationBeats;
    if (requiredEnd > lengthBeats) {
      setPatternLength(activePatternId, roundUpToMultiple(requiredEnd, beatsPerBar));
    }
    if (d.mode === "create") {
      lastDurRef.current = draft.durationBeats;
      const { id: _omit, ...rest } = draft;
      void _omit;
      addNote(rest);
    } else {
      lastDurRef.current = draft.durationBeats;
      updateNote(d.noteId, {
        startBeat: draft.startBeat,
        durationBeats: draft.durationBeats,
        midi: draft.midi,
      });
    }
    setDraft(null);
  };

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!pattern) return;
    const rect = gridRef.current!.getBoundingClientRect();
    const beat = (e.clientX - rect.left) / BEAT_W;
    const midi = HIGH - Math.floor((e.clientY - rect.top) / ROW_H);
    const hit = noteAt(beat, midi);
    if (hit) {
      removeNote(hit.note.id);
      if (selectedNoteId === hit.note.id) setSelectedNoteId(null);
    }
  };

  const onKeysClick = (e: React.MouseEvent) => {
    const rect = keysRef.current!.getBoundingClientRect();
    const midi = HIGH - Math.floor((e.clientY - rect.top) / ROW_H);
    audition(clamp(midi, LOW, HIGH));
  };

  // delete selected note via keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if ((e.key === "Delete" || e.key === "Backspace") && selectedNoteId) {
        removeNote(selectedNoteId);
        setSelectedNoteId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedNoteId, removeNote]);

  return (
    <>
      <div className="editor-header">
        <span className="title">{pattern?.name ?? "No beat"}</span>
        <span className="hint">
          click to add · drag to move · drag edge to resize · right-click to delete
        </span>
        <div className="spacer" style={{ flex: 1 }} />
        <SnapControl />
      </div>
      <div className="piano-roll-wrap">
        <div className="pr-inner" style={{ position: "relative", width: KEY_W + gridW, height: totalH }}>
          <canvas
            ref={keysRef}
            className="piano-roll-canvas"
            style={{ position: "sticky", left: 0, zIndex: 2, cursor: "pointer" }}
            onClick={onKeysClick}
          />
          <canvas
            ref={gridRef}
            className="piano-roll-canvas"
            style={{ position: "absolute", left: KEY_W, top: 0, cursor: cursorStyle }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={() => setCursorStyle("crosshair")}
            onContextMenu={onContextMenu}
          />
        </div>
      </div>
    </>
  );
}

function SnapControl() {
  const beatSnap = useStore((s) => s.beatSnap);
  const set = useStore.setState;
  const options: [string, number][] = [
    ["1/1", 1],
    ["1/2", 0.5],
    ["1/4", 0.25],
    ["1/8", 0.125],
  ];
  return (
    <div className="group" style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <label style={{ color: "var(--text-dim)", fontSize: 11 }}>Snap</label>
      <select value={beatSnap} onChange={(e) => set({ beatSnap: Number(e.target.value) })}>
        {options.map(([label, v]) => (
          <option key={label} value={v}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
