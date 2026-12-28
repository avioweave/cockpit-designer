// history.js - undo and redo. Each step is a JSON snapshot of the whole layout taken just before a change.
// Layouts are small (a few dozen items), so snapshots are simpler and safer than recording each kind of edit.
//
//   history.record(layout)            call BEFORE changing the layout (one call per gesture, not per pixel)
//   layout = history.undo(layout)     returns the previous layout (or null), remembers `layout` for redo
//   layout = history.redo(layout)

export class History {
  constructor(limit = 200) {
    this.limit = limit;
    this.past = [];
    this.future = [];
  }

  record(layout) {
    const snap = JSON.stringify(layout);
    if (this.past.at(-1) === snap) return;       // nothing changed since the last step
    this.past.push(snap);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  // Drop the last recorded step when a gesture turned out to change nothing (e.g. a click without a drag).
  discardIfUnchanged(layout) {
    if (this.past.at(-1) === JSON.stringify(layout)) this.past.pop();
  }

  undo(current) {
    if (!this.past.length) return null;
    this.future.push(JSON.stringify(current));
    return JSON.parse(this.past.pop());
  }

  redo(current) {
    if (!this.future.length) return null;
    this.past.push(JSON.stringify(current));
    return JSON.parse(this.future.pop());
  }

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  clear() { this.past = []; this.future = []; }
}
