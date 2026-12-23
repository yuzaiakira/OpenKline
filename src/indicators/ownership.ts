import type { IndicatorDefinition } from "./types.js";

const trustedBuiltInCalculators = new Map<string, IndicatorDefinition["calculate"]>();
const trustedBuiltInInstances = new WeakSet<object>();

/** @internal Register a library-owned calculator for internal result ownership. */
export function registerTrustedBuiltInCalculator(definition: IndicatorDefinition): void {
  trustedBuiltInCalculators.set(definition.metadata.id.toUpperCase(), definition.calculate);
}

/** @internal Trust only the original library-owned calculation function. */
export function usesTrustedBuiltInCalculator(definition: IndicatorDefinition): boolean {
  return trustedBuiltInCalculators.get(definition.metadata.id.toUpperCase()) === definition.calculate;
}

/** @internal Track instances whose calculator output is owned by this package. */
export function setTrustedBuiltInInstance(instance: object, trusted: boolean): void {
  if (trusted) trustedBuiltInInstances.add(instance);
  else trustedBuiltInInstances.delete(instance);
}

/** @internal True only for an unchanged package-owned calculation path. */
export function isTrustedBuiltInInstance(instance: object): boolean {
  return trustedBuiltInInstances.has(instance);
}
