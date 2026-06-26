import { useEffect } from "react";
import { useStore } from "../state/store";
import { engine } from "../audio/engine";

/** Drives the playhead position from the audio engine while playing. */
export function usePlayhead(): void {
  const isPlaying = useStore((s) => s.isPlaying);

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    const tick = () => {
      const bpm = useStore.getState().project.bpm;
      const beat = engine.getPositionBeats(bpm);
      useStore.getState().setPlayhead(beat);
      if (!engine.isPlaying) {
        // Engine auto-stopped at song end.
        useStore.setState({ isPlaying: false });
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);
}
