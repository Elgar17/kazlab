const listeners = new Set<() => void>();

export function onModelSwitch(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emitModelSwitch() {
  listeners.forEach((fn) => fn());
}
