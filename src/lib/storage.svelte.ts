// Writes to localStorage for the stores (library, notes, quoted passages), and notices when the browser refuses them:
// storage full, or blocked (some private modes). A refused write used to pass silently, so a note or a save looked kept
// and was gone on reload; now the layout tells the reader once.

const state = $state({ failed: false, told: false });

/** Stores `value` as JSON under `key`; returns whether the browser kept it. */
export function persist(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    state.failed = true;
    return false;
  }
}

export const storageTrouble = {
  /** A write has failed and the reader hasn't been told yet (they're told once per visit). */
  get noteDue(): boolean {
    return state.failed && !state.told;
  },
  dismiss() {
    state.told = true;
  },
};
