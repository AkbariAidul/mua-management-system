const listeners = new Set<() => void>();

/** Notifies every mounted screen that data may have changed. */
export function emitChange(): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener();
    } catch {
      // one broken listener must not block the others
    }
  }
}

export function onLocalChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
