import { useRef } from "react";
import { useStore } from "../../state/store";
import { snapBeat } from "../../utils/music";

const TL_BEAT_W = 24;
const TRACK_H = 52;
const RULER_H = 22;
const HEAD_W = 138;

type DragMode = "move" | "resize";
interface ClipDrag {
  clipId: string;
  mode: DragMode;
  startX: number;
  startY: number;
  origStartBeat: number;
  origLen: number;
  origTrackIndex: number;
  moved: boolean;
}

export function Timeline() {
  const dragRef = useRef<ClipDrag | null>(null);
  const lanesRef = useRef<HTMLDivElement>(null);

  const project = useStore((s) => s.project);
  const { tracks, clips, patterns, instruments, timeSignature } = project;
  const selectedClipId = useStore((s) => s.selectedClipId);
  const activePatternId = useStore((s) => s.activePatternId);
  const timelineSnap = useStore((s) => s.timelineSnap);
  const playheadBeat = useStore((s) => s.playheadBeat);
  const isPlaying = useStore((s) => s.isPlaying);
  const selectedInstrumentId = useStore((s) => s.selectedInstrumentId);

  const addTrack = useStore((s) => s.addTrack);
  const removeTrack = useStore((s) => s.removeTrack);
  const setTrackInstrument = useStore((s) => s.setTrackInstrument);
  const toggleMute = useStore((s) => s.toggleMute);
  const toggleSolo = useStore((s) => s.toggleSolo);
  const addClip = useStore((s) => s.addClip);
  const moveClip = useStore((s) => s.moveClip);
  const resizeClip = useStore((s) => s.resizeClip);
  const removeClip = useStore((s) => s.removeClip);
  const openClip = useStore((s) => s.openClip);
  const addPattern = useStore((s) => s.addPattern);

  const trackIndex = (id: string) => tracks.findIndex((t) => t.id === id);
  const patternRefCount = (patternId: string) =>
    clips.filter((c) => c.patternId === patternId).length;

  const maxEnd = clips.reduce((m, c) => Math.max(m, c.startBeat + c.lengthBeats), 0);
  const songBeats = Math.max(64, Math.ceil((maxEnd + 16) / 4) * 4);
  const songW = songBeats * TL_BEAT_W;
  const innerH = RULER_H + tracks.length * TRACK_H;
  const activePattern = patterns.find((p) => p.id === activePatternId);

  const beatsPerBar = timeSignature[0];

  const onClipPointerDown = (e: React.PointerEvent, clipId: string, mode: DragMode) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const clip = clips.find((c) => c.id === clipId)!;
    dragRef.current = {
      clipId,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origStartBeat: clip.startBeat,
      origLen: clip.lengthBeats,
      origTrackIndex: trackIndex(clip.trackId),
      moved: false,
    };
  };

  const onClipPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;

    if (d.mode === "resize") {
      const newLen = Math.max(
        timelineSnap,
        snapBeat(d.origLen + dx / TL_BEAT_W, timelineSnap),
      );
      resizeClip(d.clipId, newLen);
    } else {
      const newStart = Math.max(0, snapBeat(d.origStartBeat + dx / TL_BEAT_W, timelineSnap));
      const newIndex = Math.min(
        tracks.length - 1,
        Math.max(0, d.origTrackIndex + Math.round(dy / TRACK_H)),
      );
      const newTrackId = tracks[newIndex]?.id ?? tracks[d.origTrackIndex].id;
      moveClip(d.clipId, newStart, newTrackId);
    }
  };

  const onClipPointerUp = (e: React.PointerEvent, clipId: string) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d && !d.moved) openClip(clipId);
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
  };

  const onLaneDoubleClick = (e: React.MouseEvent, trackId: string) => {
    if (!activePattern) return;
    const rect = lanesRef.current!.getBoundingClientRect();
    const beat = Math.max(0, snapBeat((e.clientX - rect.left) / TL_BEAT_W, timelineSnap));
    addClip(trackId, activePattern.id, beat);
  };

  return (
    <div className="timeline-panel">
      <div className="timeline-header">
        <button onClick={() => addTrack(selectedInstrumentId)}>＋ Track</button>
        <button onClick={() => addPattern()}>＋ New Beat</button>
        <span style={{ color: "var(--text-dim)", fontSize: 11 }}>
          Active beat: <b style={{ color: "var(--text)" }}>{activePattern?.name ?? "—"}</b> ·
          double-click a lane to place it
        </span>
        <div style={{ flex: 1 }} />
        <SnapSelect />
      </div>

      <div className="timeline-scroll">
        <div className="timeline-inner" style={{ width: HEAD_W + songW, height: innerH }}>
          {/* head column (sticky left) */}
          <div
            style={{
              position: "sticky",
              left: 0,
              top: 0,
              width: HEAD_W,
              height: innerH,
              zIndex: 6,
              background: "var(--bg-panel)",
              borderRight: "1px solid var(--line)",
              float: "left",
            }}
          >
            <div style={{ height: RULER_H, borderBottom: "1px solid var(--line)" }} />
            {tracks.map((t) => (
              <div
                key={t.id}
                className="tl-track-head"
                style={{ position: "relative", left: 0, width: HEAD_W, height: TRACK_H }}
                onClick={() => useStore.getState().selectTrack(t.id)}
              >
                <span
                  className="swatch"
                  style={{
                    background: instruments.find((i) => i.id === t.instrumentId)?.color ?? "#888",
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <select
                    value={t.instrumentId}
                    onChange={(e) => setTrackInstrument(t.id, e.target.value)}
                    style={{ width: "100%", maxWidth: 76, fontSize: 11 }}
                    title="Track instrument"
                  >
                    {instruments.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  className={`tl-mini-btn ${t.muted ? "toggle-on" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleMute(t.id);
                  }}
                  title="Mute"
                >
                  M
                </button>
                <button
                  className={`tl-mini-btn ${t.solo ? "toggle-on" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSolo(t.id);
                  }}
                  title="Solo"
                >
                  S
                </button>
                <button
                  className="tl-mini-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeTrack(t.id);
                  }}
                  title="Remove track"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          {/* lanes + ruler + clips */}
          <div
            ref={lanesRef}
            style={{ position: "absolute", left: HEAD_W, top: 0, width: songW, height: innerH }}
          >
            {/* ruler */}
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: songW,
                height: RULER_H,
                borderBottom: "1px solid var(--line)",
                background: "var(--bg-panel-2)",
              }}
            >
              {Array.from({ length: Math.ceil(songBeats / beatsPerBar) + 1 }).map((_, bar) => (
                <div
                  key={bar}
                  style={{
                    position: "absolute",
                    left: bar * beatsPerBar * TL_BEAT_W,
                    top: 0,
                    height: RULER_H,
                    borderLeft: "1px solid var(--line)",
                    paddingLeft: 4,
                    fontSize: 10,
                    color: "var(--text-dim)",
                    lineHeight: `${RULER_H}px`,
                  }}
                >
                  {bar + 1}
                </div>
              ))}
            </div>

            {/* lanes */}
            {tracks.map((t, i) => (
              <div
                key={t.id}
                onDoubleClick={(e) => onLaneDoubleClick(e, t.id)}
                style={{
                  position: "absolute",
                  top: RULER_H + i * TRACK_H,
                  left: 0,
                  width: songW,
                  height: TRACK_H,
                  borderBottom: "1px solid var(--line-soft)",
                  backgroundColor: i % 2 ? "rgba(255,255,255,0.015)" : "transparent",
                  backgroundImage: `repeating-linear-gradient(90deg, transparent, transparent ${
                    beatsPerBar * TL_BEAT_W - 1
                  }px, var(--line-soft) ${beatsPerBar * TL_BEAT_W - 1}px, var(--line-soft) ${
                    beatsPerBar * TL_BEAT_W
                  }px)`,
                }}
              />
            ))}

            {/* clips */}
            {clips.map((c) => {
              const i = trackIndex(c.trackId);
              if (i < 0) return null;
              const track = tracks[i];
              const inst = instruments.find((x) => x.id === track.instrumentId);
              const pattern = patterns.find((p) => p.id === c.patternId);
              const shared = patternRefCount(c.patternId) > 1;
              return (
                <div
                  key={c.id}
                  className={`tl-clip ${selectedClipId === c.id ? "selected" : ""}`}
                  style={{
                    left: c.startBeat * TL_BEAT_W,
                    top: RULER_H + i * TRACK_H + 5,
                    width: Math.max(10, c.lengthBeats * TL_BEAT_W),
                    height: TRACK_H - 12,
                    background: inst?.color ?? "#5a6",
                  }}
                  onPointerDown={(e) => onClipPointerDown(e, c.id, "move")}
                  onPointerMove={onClipPointerMove}
                  onPointerUp={(e) => onClipPointerUp(e, c.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    removeClip(c.id);
                  }}
                  title={`${pattern?.name ?? "beat"} — drag to move / across tracks, drag edge to resize, click to edit, right-click to delete`}
                >
                  {pattern?.name ?? "beat"}
                  {shared && <span className="shared-badge">⛓ shared ×{patternRefCount(c.patternId)}</span>}
                  <div
                    className="resize-handle"
                    onPointerDown={(e) => onClipPointerDown(e, c.id, "resize")}
                    onPointerMove={onClipPointerMove}
                    onPointerUp={(e) => onClipPointerUp(e, c.id)}
                  />
                </div>
              );
            })}

            {/* playhead */}
            {(isPlaying || playheadBeat > 0) && (
              <div
                className="playhead"
                style={{ left: playheadBeat * TL_BEAT_W, height: innerH }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SnapSelect() {
  const timelineSnap = useStore((s) => s.timelineSnap);
  const set = useStore.setState;
  const opts: [string, number][] = [
    ["Bar", 4],
    ["1/2 bar", 2],
    ["Beat", 1],
    ["1/2", 0.5],
  ];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <label style={{ color: "var(--text-dim)", fontSize: 11 }}>Snap</label>
      <select value={timelineSnap} onChange={(e) => set({ timelineSnap: Number(e.target.value) })}>
        {opts.map(([l, v]) => (
          <option key={l} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}
