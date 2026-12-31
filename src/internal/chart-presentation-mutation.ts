type MutationRunner = <T>(operation: () => T) => T;

const runners = new WeakMap<object, MutationRunner>();

/** Registers the private synchronous mutation boundary used by presentation adapters. */
export function registerChartPresentationMutationRunner(owner: object, runner: MutationRunner): void {
  runners.set(owner, runner);
}

export function unregisterChartPresentationMutationRunner(owner: object): void {
  runners.delete(owner);
}

/** Allows a presentation adapter to update derived display series during replay. */
export function runChartPresentationMutation<T>(owner: object, operation: () => T): T {
  const runner = runners.get(owner);
  return runner === undefined ? operation() : runner(operation);
}
