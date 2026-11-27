/* Autosave: waits for a pause in typing, never overlaps another save, and never
   publishes. `persist` resolves to a short success message, or throws. */
import { state, errorText } from './ui.js';

export function createAutosave({ view, status, persist, enabled = () => true, delay = 2500 }) {
  let version = 0;
  let timer = null;
  let queue = Promise.resolve();
  /** Run a save alone. The form is marked clean only if nothing changed meanwhile. */
  function exclusive(task) {
    clearTimeout(timer);
    const result = queue.then(async () => {
      const started = version;
      const done = await task();
      if (done && view.isConnected) {
        if (started === version) state.dirty = false;
        else { status.textContent = 'Unsaved changes'; schedule(); }
      }
      return done;
    });
    queue = result.catch(() => {});
    return result;
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(tick, delay); }
  function tick() {
    if (!view.isConnected || !state.dirty || !enabled()) return;
    // Wait while a dialog is open, e.g. "Leave without saving?".
    if (document.querySelector('dialog[open]')) { schedule(); return; }
    exclusive(async () => {
      if (!view.isConnected || !state.dirty) return false;
      status.textContent = 'Autosaving…';
      try { const message = await persist(); status.textContent = `${message} at ${new Date().toLocaleTimeString()}`; return true; }
      catch (e) { status.textContent = `Autosave failed: ${errorText(e)} Your changes are still here.`; return false; }
    }).catch(() => {});
  }
  return {
    exclusive,
    touch() { version += 1; state.dirty = true; status.textContent = 'Unsaved changes'; if (enabled()) schedule(); },
  };
}
