![leitmotif](public/banner.png)

An all-in-one, browser-based **chiptune music production app**. Compose
instrument-agnostic note patterns ("beats") in an Online-Sequencer-style piano
roll, arrange them as clips across instrument tracks in a video-editor-style
timeline, layer effects, and export to WAV / MP3 / MIDI.

## Quick start

```bash
npm install
npm run dev      # http://localhost:5173
```

Click **Enter Studio** (browsers require a gesture before audio can start), then:

- **Top bar** — pick the audition instrument, add chiptune presets, import a
  custom sound, transport (play/stop) and BPM.
- **Center (Beat editor)** — click the grid to add notes, drag to move, drag a
  note's right edge to resize, right-click (or select + Delete) to remove, click
  a piano key to audition. `Snap` sets the grid resolution.
- **Bottom (Timeline)** — `＋ Track` adds an instrument track; `＋ New Beat`
  creates a pattern. Double-click a lane to drop the active beat as a clip.
  Drag clips to reposition / across tracks (changing instrument), drag the edge
  to resize, **click a clip to open its beat** in the editor, right-click to
  delete.
- **Left panel** — project settings (BPM, key, scale, time signature, master
  volume), export (WAV/MP3/MIDI), and project Save/Load.
- **Right panel** — inspector for the selected instrument: mix, synth params
  (wave + ADSR) or sample tuning, and insert effects (reverb / delay /
  distortion / EQ).

## Core concept: beats are instrument-agnostic

A **pattern** ("beat") is just notes — it has no instrument. The instrument
comes from the **track** a clip sits on. One pattern can be referenced by many
clips, so:

- Editing a beat used by multiple clips prompts **"This clip only"** (forks an
  independent copy) vs **"All instances"** (edits the shared beat). Shared clips
  show a `⛓ shared ×N` badge.
- Dragging a clip to another track plays the same beat through a different
  instrument.

## Custom instruments

Import any audio file: its root pitch is auto-detected (pitchy / MPM), and it
becomes playable across the keyboard with **length-preserving pitch shifting**
(SoundTouch time-stretch), so transposed notes keep their duration. Fine-tune
the root note and cents in the inspector.

## Tech

React + TypeScript + Vite · [Tone.js](https://tonejs.github.io) (synths,
scheduling, effects, offline render) · Zustand + immer (state) · canvas-rendered
piano roll & timeline · pitchy (pitch detection) · soundtouchjs (pitch shift) ·
@tonejs/midi + @breezystack/lamejs (export).

## Architecture

```
src/
  audio/        engine (transport + scheduling), instruments (chiptune bank +
                node builder), customSampler (length-preserving pitch shift),
                pitchDetect, effects, export (WAV/MP3/MIDI)
  state/        types (data model), store (zustand), projectIO (save/load JSON)
  components/   TopBar, BeatEditor/PianoRoll, Timeline, LeftPanel, RightPanel,
                Dialogs/EditScopeDialog
  utils/        music (note/freq/beat math, scales), wavEncoder, id
```

## Scripts

- `npm run dev` — dev server
- `npm run build` — typecheck + production build
- `npm run typecheck` — types only
