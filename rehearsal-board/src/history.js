// Undo/redo over immutable snapshots. Cap keeps memory bounded.

export function createHistory(limit = 100) {
  let past = [];
  let future = [];

  const capped = (list) => (list.length > limit ? list.slice(list.length - limit) : list);

  return {
    /** Record the state *before* a mutation; any new action clears redo. */
    push(snapshot) {
      past = capped([...past, snapshot]);
      future = [];
    },
    /** Returns the previous snapshot (or null) and stores `current` for redo. */
    undo(current) {
      if (!past.length) return null;
      const previous = past[past.length - 1];
      past = past.slice(0, -1);
      future = [...future, current];
      return previous;
    },
    redo(current) {
      if (!future.length) return null;
      const next = future[future.length - 1];
      future = future.slice(0, -1);
      past = capped([...past, current]);
      return next;
    },
    clear() {
      past = [];
      future = [];
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    get size() {
      return past.length;
    },
  };
}
