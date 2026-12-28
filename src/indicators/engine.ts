import { CandleStore, adoptCandleStoreData, getCandleStoreMutation, getCandleStoreView } from "../core/candle-store.js";
import type { Candle } from "../types.js";
import { setTrustedBuiltInInstance, usesTrustedBuiltInCalculator } from "./ownership.js";
import { compactBuiltInResult, rebindCompactResultTimeline } from "./compact-result.js";
import { getInitialPreviousLatestState } from "./initial-state.js";
import {
  IndicatorLifecycleError,
  type IndicatorDefinition,
  type IndicatorInstance,
  type IndicatorIncrementalUpdate,
  type IndicatorMetadata,
  type IndicatorPoint,
  type IndicatorResult,
} from "./types.js";

export class IndicatorRegistry {
  private readonly definitions = new Map<string, IndicatorDefinition>();

  public register<P extends Record<string, unknown>>(definition: IndicatorDefinition<P>): void {
    const id = normalizeId(definition.metadata.id);
    if (id !== definition.metadata.id) {
      throw new Error(`Indicator id must be uppercase alphanumeric with hyphens: ${definition.metadata.id}`);
    }
    if (this.definitions.has(id)) {
      throw new Error(`Indicator already registered: ${id}`);
    }
    this.definitions.set(id, definition);
  }

  public unregister(id: string): boolean {
    return this.definitions.delete(normalizeId(id));
  }

  public has(id: string): boolean {
    return this.definitions.has(normalizeId(id));
  }

  public getMetadata(id: string): IndicatorMetadata {
    return this.require(id).metadata;
  }

  public listMetadata(): IndicatorMetadata[] {
    return [...this.definitions.values()].map((definition) => cloneMetadata(definition.metadata));
  }

  public create(id: string, parameters: unknown): IndicatorInstance {
    return new ManagedIndicator(this.require(id), parameters);
  }

  private require(id: string): IndicatorDefinition {
    const definition = this.definitions.get(normalizeId(id));
    if (definition === undefined) {
      throw new Error(`Unknown indicator: ${id}`);
    }
    return definition;
  }
}

const sharedIndicatorInputs = new WeakSet<readonly Candle[]>();

/** @internal Share a chart-owned immutable input snapshot across indicator instances. */
export function shareIndicatorInputView(input: readonly Candle[]): readonly Candle[] {
  sharedIndicatorInputs.add(input);
  return input;
}

class ManagedIndicator implements IndicatorInstance {
  private readonly store = new CandleStore();
  private parameters: Record<string, unknown>;
  private result: IndicatorResult;
  private incrementalState: unknown;
  private incrementalStateBeforeLatest: unknown;
  private correctionCheckpoint: { index: number; stateBefore: unknown; stateAfter: unknown } | undefined;
  private usesSharedInput = false;
  private processedInputLength = 0;
  private processedLatestTime: number | undefined;
  private disposed = false;

  public constructor(private readonly definition: IndicatorDefinition, parameters: unknown) {
    this.parameters = cloneParameters(definition.validateParameters(parameters));
    const trusted = usesTrustedBuiltInCalculator(definition);
    this.result = definition.calculate([], trusted ? this.parameters : cloneParameters(this.parameters));
    validateResult(this.result, definition.metadata);
    this.incrementalState = definition.initializeIncrementalState?.([], trusted ? this.parameters : cloneParameters(this.parameters));
    this.incrementalStateBeforeLatest = undefined;
    this.correctionCheckpoint = undefined;
    setTrustedBuiltInInstance(this, usesTrustedBuiltInCalculator(definition));
  }

  public get id(): string {
    return this.definition.metadata.id;
  }

  public get metadata(): IndicatorMetadata {
    return cloneMetadata(this.definition.metadata);
  }

  public setInput(input: readonly Candle[]): void {
    this.assertAlive();
    this.usesSharedInput = sharedIndicatorInputs.has(input);
    if (this.usesSharedInput) adoptCandleStoreData(this.store, input as Candle[]);
    else this.store.setData(input);
    this.recalculate();
    this.recordProcessedInput();
  }

  public update(candle: Candle): void {
    this.assertAlive();
    const previousInputLength = this.usesSharedInput ? this.processedInputLength : this.store.length;
    const lastTime = this.usesSharedInput ? this.processedLatestTime : this.store.getLatestTime();
    if (!this.usesSharedInput) this.store.update(candle);
    const inputLength = this.store.length;
    const isAppend = this.usesSharedInput
      ? inputLength > previousInputLength && this.store.getLatestTime() === candle.time
      : lastTime === undefined || candle.time > lastTime;
    const isLatestReplacement = lastTime !== undefined
      && candle.time === lastTime
      && (!this.usesSharedInput || inputLength === previousInputLength);
    if ((isAppend || isLatestReplacement) && usesTrustedBuiltInCalculator(this.definition)) {
      rebindCompactResultTimeline(this.result, getCandleStoreView(this.store));
    }
    if ((isAppend || isLatestReplacement) && this.definition.calculateIncremental !== undefined) {
      let incrementalInputLength = previousInputLength;
      let previousState = this.incrementalState;
      if (isLatestReplacement) {
        incrementalInputLength = Math.max(0, previousInputLength - 1);
        previousState = this.incrementalStateBeforeLatest ?? getInitialPreviousLatestState(this.incrementalState);
        if (previousState === undefined && this.definition.initializeIncrementalState !== undefined) {
          const source = getCandleStoreView(this.store).slice(0, incrementalInputLength);
          const trusted = usesTrustedBuiltInCalculator(this.definition);
          previousState = this.definition.initializeIncrementalState(
            trusted ? source : cloneCandles(source),
            trusted ? this.parameters : cloneParameters(this.parameters),
          );
        }
        for (const output of this.result.outputs) (output.points as Array<{ time: number; value: number | null }>).pop();
      } else {
        this.incrementalStateBeforeLatest = this.incrementalState;
      }
      const requestedLength = this.definition.incrementalInputLength?.(this.parameters);
      const previousInput = requestedLength === undefined
        ? getCandleStoreView(this.store).slice(0, incrementalInputLength)
        : getCandleStoreView(this.store).slice(Math.max(0, incrementalInputLength - Math.max(0, Math.floor(requestedLength))), incrementalInputLength);
      const previousOutputLengths = this.result.outputs.map((output) => output.points.length);
      const trusted = usesTrustedBuiltInCalculator(this.definition);
      const incremental = this.definition.calculateIncremental({
        previousInput: trusted ? previousInput : cloneCandles(previousInput),
        previousInputLength: incrementalInputLength,
        previousResult: trusted ? this.result : cloneResult(this.result),
        ...(previousState === undefined ? {} : { previousState }),
        candle: { ...candle },
        parameters: trusted ? this.parameters : cloneParameters(this.parameters),
      });
      if (incremental !== undefined) {
        const rawUpdate = isIncrementalUpdate(incremental) ? incremental : { result: incremental };
        const update = trusted ? rawUpdate : { ...rawUpdate, result: cloneResult(rawUpdate.result) };
        validateIncrementalResult(update.result, this.definition.metadata, previousOutputLengths, "state" in update);
        this.result = trusted ? compactBuiltInResult(update.result, getCandleStoreView(this.store)) : update.result;
        if ("state" in update) this.incrementalState = update.state;
        if (isLatestReplacement && previousState !== undefined) this.incrementalStateBeforeLatest = previousState;
        this.recordProcessedInput();
        return;
      }
    }
    const nextInput = getCandleStoreView(this.store);
    const mutation = getCandleStoreMutation(this.store);
    const mutationIndex = this.usesSharedInput
      ? findCandleIndex(nextInput, candle.time)
      : mutation.index;
    if (
      !isAppend
      && !isLatestReplacement
      && (mutation.kind === "replace" || mutation.kind === "insert" || this.usesSharedInput)
      && this.recalculateHistoricalMutation(nextInput, mutationIndex)
    ) {
      this.recordProcessedInput();
      return;
    }
    const trusted = usesTrustedBuiltInCalculator(this.definition);
    const calculated = this.definition.calculate(trusted ? nextInput : cloneCandles(nextInput), trusted ? this.parameters : cloneParameters(this.parameters));
    this.result = trusted ? compactBuiltInResult(calculated, nextInput) : cloneResult(calculated);
    setTrustedBuiltInInstance(this, trusted);
    validateResult(this.result, this.definition.metadata);
    this.incrementalState = this.definition.initializeIncrementalState?.(trusted ? nextInput : cloneCandles(nextInput), trusted ? this.parameters : cloneParameters(this.parameters));
    this.incrementalStateBeforeLatest = undefined;
    this.correctionCheckpoint = undefined;
    this.recordProcessedInput();
  }

  public setParameters(parameters: unknown): void {
    this.assertAlive();
    this.parameters = cloneParameters(this.definition.validateParameters(parameters));
    this.recalculate();
  }

  public getInput(): Candle[] {
    this.assertAlive();
    return this.store.getAll();
  }

  public getResult(): IndicatorResult {
    this.assertAlive();
    return cloneResult(this.result);
  }

  public getResultReference(): IndicatorResult {
    this.assertAlive();
    return this.result;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.store.setData([]);
    this.result = emptyResult(this.definition.metadata.id, this.parameters);
    this.incrementalState = undefined;
    this.incrementalStateBeforeLatest = undefined;
    this.correctionCheckpoint = undefined;
    this.usesSharedInput = false;
    this.processedInputLength = 0;
    this.processedLatestTime = undefined;
  }

  private recalculate(): void {
    const input = getCandleStoreView(this.store);
    const trusted = usesTrustedBuiltInCalculator(this.definition);
    const calculated = this.definition.calculate(trusted ? input : cloneCandles(input), trusted ? this.parameters : cloneParameters(this.parameters));
    this.result = trusted ? compactBuiltInResult(calculated, input) : cloneResult(calculated);
    setTrustedBuiltInInstance(this, trusted);
    validateResult(this.result, this.definition.metadata);
    this.incrementalState = this.definition.initializeIncrementalState?.(trusted ? input : cloneCandles(input), trusted ? this.parameters : cloneParameters(this.parameters));
    this.incrementalStateBeforeLatest = getInitialPreviousLatestState(this.incrementalState);
    this.correctionCheckpoint = undefined;
  }

  private recalculateHistoricalMutation(input: readonly Candle[], changedIndex: number): boolean {
    const calculateIncremental = this.definition.calculateIncremental;
    if (
      !usesTrustedBuiltInCalculator(this.definition)
      || calculateIncremental === undefined
      // Replaying a correction one candle at a time without a restorable
      // state can repeatedly scan and copy the same rolling window. Stateful
      // definitions get exact suffix replay; stateless definitions use their
      // deterministic full calculation below instead.
      || this.definition.initializeIncrementalState === undefined
      || changedIndex < 0
      || changedIndex >= input.length
    ) return false;

    const changedTime = input[changedIndex]!.time;
    const checkpoint = this.correctionCheckpoint;
    let state = checkpoint?.index === changedIndex
      ? checkpoint.stateBefore
      : checkpoint !== undefined && checkpoint.index + 1 === changedIndex
        ? checkpoint.stateAfter
        : this.definition.initializeIncrementalState?.(input.slice(0, changedIndex), this.parameters);
    let result = truncateResultFromTime(this.result, changedTime);
    rebindCompactResultTimeline(result, input);
    const stateBeforeChanged = state;
    let stateBeforeLatest: unknown;
    const requestedLength = this.definition.incrementalInputLength?.(this.parameters);
    const previousInputCapacity = requestedLength === undefined
      ? 0
      : Math.max(0, Math.floor(requestedLength));
    const previousOutputLengths = result.outputs.map((output) => output.points.length);
    const advance = (index: number): boolean => {
      const previousInputStart = requestedLength === undefined
        ? 0
        : Math.max(0, index - previousInputCapacity);
      const previousInput = input.slice(previousInputStart, index);
      for (let outputIndex = 0; outputIndex < result.outputs.length; outputIndex += 1) {
        previousOutputLengths[outputIndex] = result.outputs[outputIndex]!.points.length;
      }
      if (index === input.length - 1) stateBeforeLatest = state;
      const incremental = calculateIncremental({
        previousInput,
        previousInputLength: index,
        previousResult: result,
        ...(state === undefined ? {} : { previousState: state }),
        candle: input[index]!,
        parameters: this.parameters,
      });
      if (incremental === undefined) return false;
      const hasState = isIncrementalUpdate(incremental);
      const nextResult = hasState ? incremental.result : incremental;
      validateIncrementalResult(nextResult, this.definition.metadata, previousOutputLengths, hasState);
      result = nextResult;
      if (hasState && "state" in incremental) state = incremental.state;
      return true;
    };

    let stateAfterChanged = state;
    for (let index = changedIndex; index < input.length; index += 1) {
      if (index === input.length - 1) stateBeforeLatest = state;
      if (!advance(index)) return false;
      if (index === changedIndex) stateAfterChanged = state;
    }

    this.result = result;
    this.incrementalState = state;
    this.incrementalStateBeforeLatest = stateBeforeLatest;
    this.correctionCheckpoint = {
      index: changedIndex,
      stateBefore: stateBeforeChanged,
      stateAfter: stateAfterChanged,
    };
    return true;
  }

  private recordProcessedInput(): void {
    this.processedInputLength = this.store.length;
    this.processedLatestTime = this.store.getLatestTime();
  }

  private assertAlive(): void {
    if (this.disposed) {
      throw new IndicatorLifecycleError(`Indicator has been disposed: ${this.definition.metadata.id}`);
    }
  }
}

function isIncrementalUpdate(value: IndicatorResult | IndicatorIncrementalUpdate): value is IndicatorIncrementalUpdate {
  return typeof value === "object" && value !== null && "result" in value;
}

function normalizeId(id: string): string {
  return id.trim().toUpperCase();
}

function cloneCandles(input: readonly Candle[]): Candle[] {
  return input.map((candle) => ({ ...candle }));
}

function findCandleIndex(input: readonly Candle[], time: number): number {
  let low = 0;
  let high = input.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((input[middle]?.time ?? Number.POSITIVE_INFINITY) < time) low = middle + 1;
    else high = middle;
  }
  return low < input.length && input[low]?.time === time ? low : -1;
}

function truncateResultFromTime(result: IndicatorResult, changedTime: number): IndicatorResult {
  for (const output of result.outputs) {
    const points = output.points as IndicatorPoint[];
    points.length = lowerBoundPointTime(points, changedTime);
  }
  return result;
}

function lowerBoundPointTime(points: readonly IndicatorPoint[], time: number): number {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((points[middle]?.time ?? Number.POSITIVE_INFINITY) < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

function cloneParameters(parameters: Record<string, unknown>): Record<string, unknown> {
  return { ...parameters };
}

function cloneMetadata(metadata: IndicatorMetadata): IndicatorMetadata {
  return {
    ...metadata,
    parameters: metadata.parameters.map((parameter) => ({
      ...parameter,
      ...(parameter.values === undefined ? {} : { values: [...parameter.values] }),
    })),
    outputs: metadata.outputs.map((output) => ({ ...output })),
  };
}

function cloneResult(result: IndicatorResult): IndicatorResult {
  return {
    indicatorId: result.indicatorId,
    parameters: { ...result.parameters },
    outputs: result.outputs.map((output) => ({
      ...output,
      points: output.points.map((point) => ({ ...point })),
    })),
  };
}

function emptyResult(indicatorId: string, parameters: Record<string, unknown>): IndicatorResult {
  return { indicatorId, parameters: { ...parameters }, outputs: [] };
}

function validateResult(result: IndicatorResult, metadata: IndicatorMetadata): void {
  if (result.indicatorId !== metadata.id) {
    throw new Error(`Indicator result id mismatch: expected ${metadata.id}, got ${result.indicatorId}`);
  }
  const outputIds = new Set(metadata.outputs.map((output) => output.id));
  for (const output of result.outputs) {
    if (!outputIds.has(output.id)) throw new Error(`Unknown output for ${metadata.id}: ${output.id}`);
    let previousTime: number | undefined;
    for (const point of output.points) {
      if (!Number.isInteger(point.time) || point.time < 0) throw new Error(`Invalid output timestamp for ${metadata.id}`);
      if (previousTime !== undefined && point.time <= previousTime) throw new Error(`Output timestamps are not ascending for ${metadata.id}`);
      if (point.value !== null && !Number.isFinite(point.value)) throw new Error(`Invalid output value for ${metadata.id}`);
      previousTime = point.time;
    }
  }
}

function validateIncrementalResult(result: IndicatorResult, metadata: IndicatorMetadata, previousOutputLengths: readonly number[], allowUnchangedOutput = false): void {
  if (result.indicatorId !== metadata.id || result.outputs.length !== metadata.outputs.length) {
    throw new Error(`Invalid incremental result for ${metadata.id}`);
  }
  result.outputs.forEach((output, index) => {
    const definition = metadata.outputs[index];
    const previousLength = previousOutputLengths[index];
    if (allowUnchangedOutput && definition !== undefined && output.id === definition.id && previousLength !== undefined && output.points.length === previousLength) return;
    const last = output.points[output.points.length - 1];
    const previous = output.points[output.points.length - 2];
    if (definition === undefined || output.id !== definition.id || previousLength === undefined || output.points.length !== previousLength + 1 || last === undefined) {
      throw new Error(`Incremental output length mismatch for ${metadata.id}:${output.id}`);
    }
    if (!Number.isInteger(last.time) || last.time < 0 || (last.value !== null && !Number.isFinite(last.value))) {
      throw new Error(`Invalid incremental output point for ${metadata.id}:${output.id}`);
    }
    if (previous !== undefined && last.time <= previous.time) {
      throw new Error(`Incremental output timestamps are not ascending for ${metadata.id}:${output.id}`);
    }
  });
}
