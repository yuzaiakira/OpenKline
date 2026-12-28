const previousLatestState = new WeakMap<object, unknown>();

/** @internal Associates an initializer's state with its exact pre-latest state. */
export function setInitialPreviousLatestState(state: unknown, previous: unknown): void {
  if (typeof state === "object" && state !== null && typeof previous === "object" && previous !== null) {
    previousLatestState.set(state, previous);
  }
}

/** @internal Reads the weakly owned checkpoint prepared during full calculation. */
export function getInitialPreviousLatestState(state: unknown): unknown {
  return typeof state === "object" && state !== null ? previousLatestState.get(state) : undefined;
}
