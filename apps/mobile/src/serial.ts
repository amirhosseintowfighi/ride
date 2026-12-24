const running = new WeakMap<object, Promise<unknown>>();

/** Runs jobs on the same `key` one after another, or the same thing would be sent twice. */
export function serial<T>(key: object, job: () => Promise<T>): Promise<T> {
  const next = (running.get(key) ?? Promise.resolve()).then(job);
  running.set(
    key,
    next.catch(() => {}),
  );
  return next;
}
