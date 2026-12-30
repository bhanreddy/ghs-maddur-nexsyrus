// Invalidate camera callbacks synchronously before auth switches the HTTP identity.
const listeners = new Set<() => void>();
export function watchScannerIdentity(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}
export function resetScanners() {
  listeners.forEach((stop) => stop());
}
