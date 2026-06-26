import { useStore } from "../../state/store";

export function EditScopeDialog() {
  const dialog = useStore((s) => s.editDialog);
  const resolve = useStore((s) => s.resolveEditScope);
  const cancel = useStore((s) => s.cancelEditScope);
  if (!dialog) return null;

  return (
    <div className="dialog-backdrop" onClick={cancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h2>Edit shared beat</h2>
        <p>
          “{dialog.patternName}” is used by {dialog.refCount} clips. Apply this change to every
          instance, or only to this clip (creating an independent copy)?
        </p>
        <div className="dialog-actions">
          <button onClick={cancel}>Cancel</button>
          <button onClick={() => resolve("this")}>This clip only</button>
          <button className="primary" onClick={() => resolve("all")}>
            All instances
          </button>
        </div>
      </div>
    </div>
  );
}
