import { CandleStore, getCandleStoreView } from "../core/candle-store.js";
import type { Candle } from "../types.js";
import {
  IndicatorLifecycleError,
  type IndicatorDefinition,
  type IndicatorInstance,
  type IndicatorIncrementalUpdate,
  type IndicatorMetadata,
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
  private usesSharedInput = false;
  private processedInputLength = 0;
  private processedLatestTime: number | undefined;
  private disposed = false;

  public constructor(private readonly definition: IndicatorDefinition, parameters: unknown) {
    this.parameters = cloneParameters(definition.validateParameters(parameters));
    this.result = definition.calculate([], this.parameters);
    validateResult(this.result, definition.metadata);
    this.incrementalState = definition.initializeIncrementalState?.([], this.parameters);
    this.incrementalStateBeforeLatest = undefined;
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
    if (this.usesSharedInput) this.store.adoptData(input as Candle[]);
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
    if ((isAppend || isLatestReplacement) && this.definition.calculateIncremental !== undefined) {
      let incrementalInputLength = previousInputLength;
      let previousState = this.incrementalState;
      if (isLatestReplacement) {
        incrementalInputLength = Math.max(0, previousInputLength - 1);
        previousState = this.incrementalStateBeforeLatest;
        if (previousState === undefined && this.definition.initializeIncrementalState !== undefined) {
          previousState = this.definition.initializeIncrementalState(getCandleStoreView(this.store).slice(0, incrementalInputLength), this.parameters);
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
      const incremental = this.definition.calculateIncremental({
        previousInput,
        previousInputLength: incrementalInputLength,
        previousResult: this.result,
        ...(previousState === undefined ? {} : { previousState }),
        candle: { ...candle },
        parameters: this.parameters,
      });
      if (incremental !== undefined) {
        const update = isIncrementalUpdate(incremental) ? incremental : { result: incremental };
        validateIncrementalResult(update.result, this.definition.metadata, previousOutputLengths, "state" in update);
        this.result = update.result;
        if ("state" in update) this.incrementalState = update.state;
        if (isLatestReplacement && previousState !== undefined) this.incrementalStateBeforeLatest = previousState;
        this.recordProcessedInput();
        return;
      }
    }
    const nextInput = getCandleStoreView(this.store);
    this.result = cloneResult(this.definition.calculate(nextInput, this.parameters));
    validateResult(this.result, this.definition.metadata);
    this.incrementalState = this.definition.initializeIncrementalState?.(nextInput, this.parameters);
    this.incrementalStateBeforeLatest = undefined;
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
    this.usesSharedInput = false;
    this.processedInputLength = 0;
    this.processedLatestTime = undefined;
  }

  private recalculate(): void {
    const input = getCandleStoreView(this.store);
    const calculated = this.definition.calculate(input, this.parameters);
    this.result = cloneResult(calculated);
    validateResult(this.result, this.definition.metadata);
    this.incrementalState = this.definition.initializeIncrementalState?.(input, this.parameters);
    this.incrementalStateBeforeLatest = undefined;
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
