import type { Candle } from "../types.js";

/** Price observations available to OHLC-derived transformations. */
export type TransformationSource = "close" | "high-low";

export type FinancialTransformationSettings =
  | { readonly kind: "renko"; readonly brickSize: number | "atr"; readonly atrPeriod?: number; readonly reversalBricks?: 1 | 2; readonly source?: TransformationSource; readonly showDeveloping?: boolean; readonly maxElements?: number }
  | { readonly kind: "kagi"; readonly reversal: number; readonly reversalMode?: "absolute" | "percent"; readonly source?: TransformationSource; readonly maxElements?: number }
  | { readonly kind: "line-break"; readonly lineCount?: number; readonly showDeveloping?: boolean; readonly maxElements?: number }
  | { readonly kind: "point-and-figure"; readonly boxSize: number; readonly reversalBoxes?: number; readonly source?: TransformationSource; readonly maxElements?: number }
  | { readonly kind: "range-bars"; readonly range: number; readonly showDeveloping?: boolean; readonly maxElements?: number };

export interface SourceRangeMapping {
  /** Inclusive raw-candle index range that contributed to this element. */
  readonly sourceStartIndex: number;
  readonly sourceEndIndex: number;
  /** Original UTC millisecond timestamps. These are never synthesized. */
  readonly sourceStartTime: number;
  readonly sourceEndTime: number;
}

interface DerivedElementBase extends SourceRangeMapping {
  /** Stable ordinal within one deterministic reconstruction. */
  readonly displayIndex: number;
  /** True while the final financial element can still change with new input. */
  readonly provisional: boolean;
}

export interface DerivedBar extends DerivedElementBase {
  readonly kind: "bar";
  readonly transform: "renko" | "line-break" | "range-bars";
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  readonly direction: -1 | 0 | 1;
}

export interface KagiSegment extends DerivedElementBase {
  readonly kind: "kagi-segment";
  readonly fromPrice: number;
  readonly toPrice: number;
  readonly direction: -1 | 1;
  readonly thickness: "yin" | "yang";
}

export interface PointAndFigureColumn extends DerivedElementBase {
  readonly kind: "point-and-figure-column";
  readonly direction: "X" | "O";
  readonly bottomBox: number;
  readonly topBox: number;
  readonly boxSize: number;
  readonly boxCount: number;
}

export type DerivedFinancialElement = DerivedBar | KagiSegment | PointAndFigureColumn;

export interface FinancialTransformationResult {
  readonly kind: FinancialTransformationSettings["kind"];
  readonly revision: number;
  readonly elements: readonly DerivedFinancialElement[];
  readonly sourceCount: number;
}

/** Small update payload for live chart consumers that do not need a full snapshot. */
export interface FinancialTransformationDelta {
  readonly kind: FinancialTransformationSettings["kind"];
  readonly revision: number;
  readonly sourceCount: number;
  readonly firstChangedDisplayIndex: number;
  readonly changed: readonly DerivedFinancialElement[];
}

export class GeneratedOutputLimitError extends Error {
  public constructor(readonly limit: number, readonly kind: FinancialTransformationSettings["kind"]) {
    super(`${kind} transformation exceeded the configured ${limit} element limit`);
    this.name = "GeneratedOutputLimitError";
  }
}

/**
 * Exact financial transformation engine with append-only mutation storage and
 * suffix replay from algorithm checkpoints. Public snapshots remain defensive
 * and linear; incremental methods return only the changed display tail.
 */
export class FinancialTransformationEngine {
  private source: Candle[] = [];
  private revision = 0;
  private elements: DerivedFinancialElement[] = [];
  private machine: MachineState;
  private checkpoints: MachineCheckpoint[] = [];
  private replayPosition: number | null = null;
  private disposed = false;

  public constructor(private settings: FinancialTransformationSettings) {
    this.settings = validateSettings(settings);
    this.machine = createMachine(this.settings);
    this.checkpoints = [checkpointOf(0, this.machine, this.elements)];
  }

  public setData(candles: readonly Candle[]): FinancialTransformationResult {
    this.assertAlive();
    const next = validateAndCopyCandles(candles);
    const rebuilt = buildMachineResult(next, this.settings);
    this.source = next;
    this.elements = rebuilt.elements;
    this.machine = rebuilt.machine;
    this.checkpoints = rebuilt.checkpoints;
    this.replayPosition = null;
    this.revision += 1;
    return this.getResult();
  }

  public append(candle: Candle): FinancialTransformationResult {
    this.appendIncremental(candle);
    return this.getResult();
  }

  /** Append one observation without copying the existing source or output arrays. */
  public appendIncremental(candle: Candle): FinancialTransformationDelta {
    this.assertAlive();
    if (this.replayPosition !== null) throw new Error("Leave replay mode before mutating the source history");
    const next = validateCandle(candle);
    const last = this.source.at(-1);
    if (last !== undefined && next.time <= last.time) throw new Error("Appended source candles must have a later timestamp");
    const draft = new ElementDraft(this.elements, this.elements.length);
    const machine = cloneMachine(this.machine);
    processCandle(machine, next, this.source.length, this.source, next, this.settings, draft);
    const provisional = developingElement(machine, this.source, this.source.length + 1, this.settings, draft.length, next);
    draft.commit(this.elements);
    this.source.push(next);
    this.machine = machine;
    this.revision += 1;
    if (this.source.length % CHECKPOINT_INTERVAL === 0) this.checkpoints.push(checkpointOf(this.source.length, machine, this.elements));
    return makeDelta(this.settings.kind, this.revision, this.source.length, draft, provisional);
  }

  public replaceLatest(candle: Candle): FinancialTransformationResult {
    this.replaceLatestIncremental(candle);
    return this.getResult();
  }

  public replaceLatestIncremental(candle: Candle): FinancialTransformationDelta {
    this.assertAlive();
    this.assertNotReplaying();
    const next = validateCandle(candle);
    const last = this.source.at(-1);
    if (last === undefined || next.time !== last.time) throw new Error("Latest replacement must preserve the latest source timestamp");
    return this.rebuildReplacement(this.source.length - 1, next);
  }

  public correct(index: number, candle: Candle): FinancialTransformationResult {
    this.correctIncremental(index, candle);
    return this.getResult();
  }

  public correctIncremental(index: number, candle: Candle): FinancialTransformationDelta {
    this.assertAlive();
    this.assertNotReplaying();
    if (!Number.isInteger(index) || index < 0 || index >= this.source.length) throw new RangeError("Correction index is outside the source history");
    const next = validateCandle(candle);
    if (next.time !== this.source[index]!.time) throw new Error("Historical replacement must preserve the source timestamp");
    return this.rebuildReplacement(index, next);
  }

  public insert(index: number, candle: Candle): FinancialTransformationResult {
    this.insertIncremental(index, candle);
    return this.getResult();
  }

  public insertIncremental(index: number, candle: Candle): FinancialTransformationDelta {
    this.assertAlive();
    this.assertNotReplaying();
    if (!Number.isInteger(index) || index < 0 || index > this.source.length) throw new RangeError("Insertion index is outside the source history");
    const next = validateCandle(candle);
    const before = this.source[index - 1];
    const after = this.source[index];
    if ((before !== undefined && next.time <= before.time) || (after !== undefined && next.time >= after.time)) throw new Error("Inserted source timestamps must preserve strict chronological order");
    const source = [...this.source.slice(0, index), next, ...this.source.slice(index)];
    return this.rebuildMutation(index, source);
  }

  public setSettings(settings: FinancialTransformationSettings): FinancialTransformationResult {
    this.assertAlive();
    const next = validateSettings(settings);
    const rebuilt = buildMachineResult(this.source, next);
    this.settings = next;
    this.elements = rebuilt.elements;
    this.machine = rebuilt.machine;
    this.checkpoints = rebuilt.checkpoints;
    this.replayPosition = null;
    this.revision += 1;
    return this.getResult();
  }

  public getResult(): FinancialTransformationResult {
    const sourceCount = this.replayPosition ?? this.source.length;
    const elements = this.elements.slice();
    const provisional = developingElement(this.machine, this.source, sourceCount, this.settings, this.elements.length);
    if (provisional !== null) elements.push(provisional);
    return { kind: this.settings.kind, revision: this.revision, elements: elements.map((element) => ({ ...element })), sourceCount };
  }

  public getSourceData(): Candle[] {
    return this.source.map((candle) => ({ ...candle }));
  }

  /** Reconstruct the display from only the requested historical source prefix. */
  public setReplayPosition(sourceCount: number): FinancialTransformationResult {
    this.assertAlive();
    if (!Number.isInteger(sourceCount) || sourceCount < 0 || sourceCount > this.source.length) throw new RangeError("Replay position is outside the source history");
    const checkpoint = this.checkpointBefore(sourceCount);
    const rebuilt = continueFromCheckpoint(this.source, this.settings, sourceCount, checkpoint, this.elements);
    this.elements = rebuilt.elements;
    this.machine = rebuilt.machine;
    this.checkpoints = [...this.checkpoints.filter((item) => item.sourceCount < checkpoint.sourceCount), ...rebuilt.checkpoints];
    this.replayPosition = sourceCount === this.source.length ? null : sourceCount;
    this.revision += 1;
    return this.getResult();
  }

  public advanceReplay(sourceCount = 1): FinancialTransformationResult {
    this.assertAlive();
    if (!Number.isInteger(sourceCount) || sourceCount < 1) throw new RangeError("Replay advance must be a positive integer");
    return this.setReplayPosition(Math.min(this.source.length, (this.replayPosition ?? this.source.length) + sourceCount));
  }

  public rewindReplay(sourceCount = 1): FinancialTransformationResult {
    this.assertAlive();
    if (!Number.isInteger(sourceCount) || sourceCount < 1) throw new RangeError("Replay rewind must be a positive integer");
    return this.setReplayPosition(Math.max(0, (this.replayPosition ?? this.source.length) - sourceCount));
  }

  public reset(): FinancialTransformationResult {
    this.assertAlive();
    const rebuilt = buildMachineResult([], this.settings);
    this.source = [];
    this.elements = [];
    this.machine = rebuilt.machine;
    this.checkpoints = rebuilt.checkpoints;
    this.replayPosition = null;
    this.revision += 1;
    return this.getResult();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.source = [];
    this.elements = [];
    this.checkpoints = [];
    this.machine = createMachine(this.settings);
    this.replayPosition = null;
    this.revision += 1;
    this.disposed = true;
  }

  private rebuildMutation(index: number, nextSource: Candle[]): FinancialTransformationDelta {
    const checkpoint = this.checkpointBefore(index);
    const rebuilt = continueFromCheckpoint(nextSource, this.settings, nextSource.length, checkpoint, this.elements);
    return this.commitRebuild(nextSource, checkpoint, rebuilt);
  }

  /** Rebuild an affected suffix against an in-place candidate without cloning the full source array. */
  private rebuildReplacement(index: number, next: Candle): FinancialTransformationDelta {
    const previous = this.source[index];
    if (previous === undefined) throw new RangeError("Replacement index is outside the source history");
    const checkpoint = this.checkpointBefore(index);
    this.source[index] = next;
    let rebuilt: MachineBuild;
    try {
      rebuilt = continueFromCheckpoint(this.source, this.settings, this.source.length, checkpoint, this.elements);
    } catch (error) {
      this.source[index] = previous;
      throw error;
    }
    return this.commitRebuild(this.source, checkpoint, rebuilt);
  }

  private checkpointBefore(index: number): MachineCheckpoint {
    let low = 0;
    let high = this.checkpoints.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (this.checkpoints[middle]!.sourceCount <= index) low = middle + 1;
      else high = middle;
    }
    return this.checkpoints[Math.max(0, low - 1)] ?? checkpointOf(0, createMachine(this.settings), []);
  }

  private commitRebuild(nextSource: Candle[], checkpoint: MachineCheckpoint, rebuilt: MachineBuild): FinancialTransformationDelta {
    this.source = nextSource;
    this.elements = rebuilt.elements;
    this.machine = rebuilt.machine;
    this.checkpoints = [...this.checkpoints.filter((item) => item.sourceCount < checkpoint.sourceCount), ...rebuilt.checkpoints];
    this.revision += 1;
    const firstChangedDisplayIndex = Math.max(0, checkpoint.elementCount - (checkpoint.tail === undefined ? 0 : 1));
    const changed = this.elements.slice(firstChangedDisplayIndex).map((element) => ({ ...element }) as DerivedFinancialElement);
    const provisional = developingElement(this.machine, this.source, this.source.length, this.settings, this.elements.length);
    if (provisional !== null) changed.push(provisional);
    return { kind: this.settings.kind, revision: this.revision, sourceCount: this.source.length, firstChangedDisplayIndex, changed };
  }

  private assertNotReplaying(): void {
    if (this.replayPosition !== null) throw new Error("Leave replay mode before mutating the source history");
  }

  private assertAlive(): void {
    if (this.disposed) throw new Error("Financial transformation engine is disposed");
  }
}

const CHECKPOINT_INTERVAL = 256;

interface AtrTracker {
  previousClose: number | undefined;
  seedCount: number;
  seedSum: number;
  value: number | undefined;
}

interface RenkoMachine {
  readonly kind: "renko";
  initialized: boolean;
  anchor: number;
  close: number;
  direction: -1 | 0 | 1;
  unassignedStart: number;
  atr: AtrTracker;
}

interface KagiMachine {
  readonly kind: "kagi";
  initialized: boolean;
  direction: -1 | 0 | 1;
  pivot: number;
  pivotIndex: number;
  extreme: number;
  extremeIndex: number;
  priorHigh: number;
  priorLow: number;
  active: KagiSegment | null;
}

interface LineBreakMachine {
  readonly kind: "line-break";
  initialized: boolean;
  direction: -1 | 0 | 1;
  unassignedStart: number;
  maxQueue: number[];
  minQueue: number[];
  maxHead: number;
  minHead: number;
}

interface RangeBarsMachine {
  readonly kind: "range-bars";
  initialized: boolean;
  open: number;
  high: number;
  low: number;
  close: number;
  unassignedStart: number;
}

interface PointFigureMachine {
  readonly kind: "point-and-figure";
  initialized: boolean;
  direction: "X" | "O" | null;
  top: number;
  bottom: number;
  unassignedStart: number;
}

type MachineState = RenkoMachine | KagiMachine | LineBreakMachine | RangeBarsMachine | PointFigureMachine;

interface MachineCheckpoint {
  readonly sourceCount: number;
  readonly elementCount: number;
  readonly machine: MachineState;
  readonly tail?: DerivedFinancialElement;
}

class ElementDraft {
  private readonly additions: DerivedFinancialElement[] = [];
  private readonly replacements = new Map<number, DerivedFinancialElement>();
  public firstChangedDisplayIndex = Number.POSITIVE_INFINITY;

  public constructor(private readonly base: readonly DerivedFinancialElement[], private readonly baseLength: number, tail?: DerivedFinancialElement) {
    if (tail !== undefined && baseLength > 0) this.set(baseLength - 1, { ...tail });
  }

  public get length(): number { return this.baseLength + this.additions.length; }

  public get(index: number): DerivedFinancialElement | undefined {
    if (index < 0 || index >= this.length) return undefined;
    return this.replacements.get(index) ?? (index < this.baseLength ? this.base[index] : this.additions[index - this.baseLength]);
  }

  public set(index: number, element: DerivedFinancialElement): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.length) throw new RangeError("Transformation draft index is outside the output");
    const copy = { ...element } as DerivedFinancialElement;
    if (index < this.baseLength) this.replacements.set(index, copy);
    else this.additions[index - this.baseLength] = copy;
    this.firstChangedDisplayIndex = Math.min(this.firstChangedDisplayIndex, index);
  }

  public append(element: DerivedFinancialElement): void {
    const index = this.length;
    this.additions.push({ ...element } as DerivedFinancialElement);
    this.firstChangedDisplayIndex = Math.min(this.firstChangedDisplayIndex, index);
  }

  public tail(): DerivedFinancialElement | undefined { return this.length === 0 ? undefined : this.get(this.length - 1); }

  public commit(target: DerivedFinancialElement[]): void {
    target.length = this.baseLength;
    for (const [index, element] of this.replacements) target[index] = element;
    for (const element of this.additions) target.push(element);
  }

  public changed(): DerivedFinancialElement[] {
    if (!Number.isFinite(this.firstChangedDisplayIndex)) return [];
    const output: DerivedFinancialElement[] = [];
    for (let index = this.firstChangedDisplayIndex; index < this.length; index += 1) {
      const element = this.get(index);
      if (element !== undefined) output.push({ ...element } as DerivedFinancialElement);
    }
    return output;
  }
}

interface MachineBuild {
  readonly elements: DerivedFinancialElement[];
  readonly machine: MachineState;
  readonly checkpoints: MachineCheckpoint[];
}

function makeDelta(kind: FinancialTransformationSettings["kind"], revision: number, sourceCount: number, draft: ElementDraft, provisional: DerivedFinancialElement | null): FinancialTransformationDelta {
  const changed = draft.changed();
  if (provisional !== null) changed.push(provisional);
  const firstChangedDisplayIndex = provisional === null
    ? Number.isFinite(draft.firstChangedDisplayIndex) ? draft.firstChangedDisplayIndex : draft.length
    : Math.min(Number.isFinite(draft.firstChangedDisplayIndex) ? draft.firstChangedDisplayIndex : provisional.displayIndex, provisional.displayIndex);
  return { kind, revision, sourceCount, firstChangedDisplayIndex, changed };
}

function createMachine(settings: FinancialTransformationSettings): MachineState {
  switch (settings.kind) {
    case "renko": return { kind: "renko", initialized: false, anchor: 0, close: 0, direction: 0, unassignedStart: 0, atr: { previousClose: undefined, seedCount: 0, seedSum: 0, value: undefined } };
    case "kagi": return { kind: "kagi", initialized: false, direction: 0, pivot: 0, pivotIndex: 0, extreme: 0, extremeIndex: 0, priorHigh: 0, priorLow: 0, active: null };
    case "line-break": return { kind: "line-break", initialized: false, direction: 0, unassignedStart: 0, maxQueue: [], minQueue: [], maxHead: 0, minHead: 0 };
    case "range-bars": return { kind: "range-bars", initialized: false, open: 0, high: 0, low: 0, close: 0, unassignedStart: 0 };
    case "point-and-figure": return { kind: "point-and-figure", initialized: false, direction: null, top: 0, bottom: 0, unassignedStart: 0 };
  }
}

function cloneMachine(machine: MachineState): MachineState {
  switch (machine.kind) {
    case "renko": return { ...machine, atr: { ...machine.atr } };
    case "kagi": return { ...machine, ...(machine.active === null ? {} : { active: { ...machine.active } }) };
    case "line-break": return { ...machine, maxQueue: machine.maxQueue.slice(), minQueue: machine.minQueue.slice() };
    case "range-bars": return { ...machine };
    case "point-and-figure": return { ...machine };
  }
}

function checkpointOf(sourceCount: number, machine: MachineState, elements: readonly DerivedFinancialElement[] | ElementDraft): MachineCheckpoint {
  const elementCount = elements.length;
  const tail = elementCount === 0 ? undefined : (elements instanceof ElementDraft ? elements.tail() : elements[elementCount - 1]);
  return { sourceCount, elementCount, machine: cloneMachine(machine), ...(tail === undefined ? {} : { tail: { ...tail } as DerivedFinancialElement }) };
}

function buildMachineResult(source: readonly Candle[], settings: FinancialTransformationSettings, sourceCount = source.length): MachineBuild {
  const machine = createMachine(settings);
  const elements: DerivedFinancialElement[] = [];
  const draft = new ElementDraft(elements, 0);
  const checkpoints = [checkpointOf(0, machine, draft)];
  for (let index = 0; index < sourceCount; index += 1) {
    processCandle(machine, source[index]!, index, source, undefined, settings, draft);
    const consumed = index + 1;
    if (consumed % CHECKPOINT_INTERVAL === 0) checkpoints.push(checkpointOf(consumed, machine, draft));
  }
  developingElement(machine, source, sourceCount, settings, draft.length);
  draft.commit(elements);
  return { elements, machine, checkpoints };
}

function continueFromCheckpoint(source: readonly Candle[], settings: FinancialTransformationSettings, sourceCount: number, checkpoint: MachineCheckpoint, elements: DerivedFinancialElement[]): MachineBuild {
  const machine = cloneMachine(checkpoint.machine);
  const draft = new ElementDraft(elements, checkpoint.elementCount, checkpoint.tail);
  const checkpoints = [{ ...checkpoint, machine: cloneMachine(checkpoint.machine), ...(checkpoint.tail === undefined ? {} : { tail: { ...checkpoint.tail } as DerivedFinancialElement }) }];
  for (let index = checkpoint.sourceCount; index < sourceCount; index += 1) {
    processCandle(machine, source[index]!, index, source, undefined, settings, draft);
    const consumed = index + 1;
    if (consumed % CHECKPOINT_INTERVAL === 0) checkpoints.push(checkpointOf(consumed, machine, draft));
  }
  developingElement(machine, source, sourceCount, settings, draft.length);
  draft.commit(elements);
  return { elements, machine, checkpoints };
}

function processCandle(machine: MachineState, candle: Candle, index: number, source: readonly Candle[], appended: Candle | undefined, settings: FinancialTransformationSettings, draft: ElementDraft): void {
  const extra = index >= source.length ? appended : undefined;
  switch (machine.kind) {
    case "renko": processRenko(machine, candle, index, source, extra, settings as Extract<FinancialTransformationSettings, { kind: "renko" }>, draft); break;
    case "kagi": processKagi(machine, candle, index, source, extra, settings as Extract<FinancialTransformationSettings, { kind: "kagi" }>, draft); break;
    case "line-break": processLineBreak(machine, candle, index, source, extra, settings as Extract<FinancialTransformationSettings, { kind: "line-break" }>, draft); break;
    case "range-bars": processRangeBars(machine, candle, index, source, extra, settings as Extract<FinancialTransformationSettings, { kind: "range-bars" }>, draft); break;
    case "point-and-figure": processPointFigure(machine, candle, index, source, extra, settings as Extract<FinancialTransformationSettings, { kind: "point-and-figure" }>, draft); break;
  }
}

function processRenko(state: RenkoMachine, candle: Candle, index: number, source: readonly Candle[], extra: Candle | undefined, settings: Extract<FinancialTransformationSettings, { kind: "renko" }>, draft: ElementDraft): void {
  if (!state.initialized) { state.initialized = true; state.anchor = candle.close; state.close = candle.close; updateAtr(state.atr, candle, settings.atrPeriod ?? 14); return; }
  const box = settings.brickSize === "atr" ? state.atr.value : settings.brickSize;
  const limit = settings.maxElements ?? 1_000_000;
  const reversalBricks = settings.reversalBricks ?? 2;
  const emit = (open: number, nextClose: number): void => {
    if (draft.length >= limit) throw new GeneratedOutputLimitError(limit, "renko");
    draft.append(makeBar("renko", draft.length, source, state.unassignedStart, index, open, nextClose, false, undefined, undefined, extra));
    state.unassignedStart = index + 1;
    state.close = nextClose;
  };
  if (box !== undefined && Number.isFinite(box) && box > 0) {
    const observe = (price: number): void => {
      if (price + box === price || price - box === price) throw new RangeError("Renko brick size is below the numeric resolution of an observed price");
      const epsilon = Math.max(Number.MIN_VALUE, box * 1e-12);
      let turns = 0;
      if (state.direction === 0) {
        while (price >= state.anchor + box - epsilon) { emit(state.anchor, state.anchor + box); state.anchor = state.close; state.direction = 1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
        while (state.direction === 0 && price <= state.anchor - box + epsilon) { emit(state.anchor, state.anchor - box); state.anchor = state.close; state.direction = -1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
        return;
      }
      if (state.direction > 0) {
        while (price >= state.close + box - epsilon) { emit(state.close, state.close + box); state.direction = 1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
        if (price <= state.close - reversalBricks * box + epsilon) {
          const open = state.close - (reversalBricks - 1) * box;
          emit(open, open - box);
          state.direction = -1;
          while (price <= state.close - box + epsilon) { emit(state.close, state.close - box); if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
        }
      } else {
        while (price <= state.close - box + epsilon) { emit(state.close, state.close - box); state.direction = -1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
        if (price >= state.close + reversalBricks * box - epsilon) {
          const open = state.close + (reversalBricks - 1) * box;
          emit(open, open + box);
          state.direction = 1;
          while (price >= state.close + box - epsilon) { emit(state.close, state.close + box); if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
        }
      }
    };
    const prices = (settings.source ?? "close") === "close" ? [candle.close] : deterministicOhlcPath(candle);
    for (const price of prices) observe(price);
  }
  updateAtr(state.atr, candle, settings.atrPeriod ?? 14);
}

function processKagi(state: KagiMachine, candle: Candle, index: number, source: readonly Candle[], extra: Candle | undefined, settings: Extract<FinancialTransformationSettings, { kind: "kagi" }>, draft: ElementDraft): void {
  if (!state.initialized) { state.initialized = true; state.pivot = candle.close; state.extreme = candle.close; state.priorHigh = candle.close; state.priorLow = candle.close; return; }
  const limit = settings.maxElements ?? 1_000_000;
  const thresholdAt = (value: number): number => settings.reversalMode === "percent" ? Math.abs(value) * settings.reversal / 100 : settings.reversal;
  const values = (settings.source ?? "close") === "close" ? [candle.close] : deterministicOhlcPath(candle);
  const updateActive = (toPrice: number): void => {
    if (state.active === null) return;
    state.active = { ...state.active, toPrice, sourceEndIndex: index, sourceEndTime: candle.time, provisional: true };
    draft.set(state.active.displayIndex, state.active);
  };
  const observe = (price: number): void => {
    if (state.direction === 0) {
      const change = price - state.pivot;
      const threshold = thresholdAt(state.pivot);
      if (threshold > 0 && Math.abs(change) >= threshold) {
        state.direction = change > 0 ? 1 : -1;
        state.extreme = price; state.extremeIndex = index;
        state.active = makeKagiSegment(draft.length, source, state.pivotIndex, index, state.pivot, price, state.direction, state.direction > 0 && price > state.priorHigh ? "yang" : "yin", true, extra);
        if (draft.length >= limit) throw new GeneratedOutputLimitError(limit, "kagi");
        draft.append(state.active);
      }
      return;
    }
    const extended = state.direction > 0 ? price > state.extreme : price < state.extreme;
    if (extended) {
      state.extreme = price;
      state.extremeIndex = index;
      if (state.active !== null) {
        const thickness = state.direction > 0
          ? price > state.priorHigh ? "yang" : state.active.thickness
          : price < state.priorLow ? "yin" : state.active.thickness;
        state.active = { ...state.active, thickness };
      }
      updateActive(price);
      return;
    }
    const reversalThreshold = thresholdAt(state.extreme);
    const reversal = reversalThreshold > 0 && (state.direction > 0 ? state.extreme - price >= reversalThreshold : price - state.extreme >= reversalThreshold);
    if (!reversal || state.active === null) return;
    const completed: KagiSegment = { ...state.active, toPrice: state.extreme, sourceEndIndex: state.extremeIndex, sourceEndTime: source[state.extremeIndex]?.time ?? extra?.time ?? candle.time, provisional: false };
    draft.set(completed.displayIndex, completed);
    if (state.direction > 0) state.priorHigh = Math.max(state.priorHigh, state.extreme); else state.priorLow = Math.min(state.priorLow, state.extreme);
    state.pivot = state.extreme; state.pivotIndex = state.extremeIndex;
    state.direction = state.direction > 0 ? -1 : 1;
    state.extreme = price; state.extremeIndex = index;
    const thickness = state.direction > 0 ? price > state.priorHigh ? "yang" : "yin" : price < state.priorLow ? "yin" : "yang";
    state.active = makeKagiSegment(draft.length, source, state.pivotIndex, index, state.pivot, price, state.direction, thickness, true, extra);
    if (draft.length >= limit) throw new GeneratedOutputLimitError(limit, "kagi");
    draft.append(state.active);
  };
  for (const price of values) observe(price);
}

function processLineBreak(state: LineBreakMachine, candle: Candle, index: number, source: readonly Candle[], extra: Candle | undefined, settings: Extract<FinancialTransformationSettings, { kind: "line-break" }>, draft: ElementDraft): void {
  const limit = settings.maxElements ?? 1_000_000;
  const lineCount = settings.lineCount ?? 3;
  if (!state.initialized) {
    state.initialized = true;
    const first = makeBar("line-break", 0, source, 0, 0, candle.open, candle.close, false, undefined, undefined, extra);
    draft.append(first);
    state.direction = Math.sign(candle.close - candle.open) as -1 | 0 | 1;
    state.unassignedStart = 1;
    state.maxQueue = [0]; state.minQueue = [0];
    return;
  }
  const cutoff = Math.max(0, draft.length - lineCount);
  while (state.maxHead < state.maxQueue.length && state.maxQueue[state.maxHead]! < cutoff) state.maxHead += 1;
  while (state.minHead < state.minQueue.length && state.minQueue[state.minHead]! < cutoff) state.minHead += 1;
  const maxClose = (draft.get(state.maxQueue[state.maxHead]!) as DerivedBar).close;
  const minClose = (draft.get(state.minQueue[state.minHead]!) as DerivedBar).close;
  const prior = (draft.get(draft.length - 1) as DerivedBar).close;
  const close = candle.close;
  let nextDirection: -1 | 0 | 1 = state.direction;
  if (state.direction >= 0 && close > maxClose) nextDirection = 1;
  else if (state.direction <= 0 && close < minClose) nextDirection = -1;
  else if (state.direction > 0 && close < minClose) nextDirection = -1;
  else if (state.direction < 0 && close > maxClose) nextDirection = 1;
  else if (state.direction === 0 && close !== prior) nextDirection = Math.sign(close - prior) as -1 | 1;
  if (nextDirection === 0 || close === prior || (nextDirection > 0 && close <= prior) || (nextDirection < 0 && close >= prior)) return;
  if (draft.length >= limit) throw new GeneratedOutputLimitError(limit, "line-break");
  draft.append(makeBar("line-break", draft.length, source, state.unassignedStart, index, prior, close, false, undefined, undefined, extra));
  state.direction = nextDirection;
  state.unassignedStart = index + 1;
  while (state.maxQueue.length > state.maxHead && (draft.get(state.maxQueue.at(-1)!) as DerivedBar).close <= close) state.maxQueue.pop();
  while (state.minQueue.length > state.minHead && (draft.get(state.minQueue.at(-1)!) as DerivedBar).close >= close) state.minQueue.pop();
  state.maxQueue.push(draft.length - 1); state.minQueue.push(draft.length - 1);
  if (state.maxHead > 1024 && state.maxHead * 2 > state.maxQueue.length) { state.maxQueue = state.maxQueue.slice(state.maxHead); state.maxHead = 0; }
  if (state.minHead > 1024 && state.minHead * 2 > state.minQueue.length) { state.minQueue = state.minQueue.slice(state.minHead); state.minHead = 0; }
}

function processRangeBars(state: RangeBarsMachine, candle: Candle, index: number, source: readonly Candle[], extra: Candle | undefined, settings: Extract<FinancialTransformationSettings, { kind: "range-bars" }>, draft: ElementDraft): void {
  const size = settings.range;
  const limit = settings.maxElements ?? 1_000_000;
  if (!state.initialized) { state.initialized = true; state.open = candle.open; state.high = candle.open; state.low = candle.open; state.close = candle.open; state.unassignedStart = 0; }
  const observe = (target: number): void => {
    let cursor = state.close;
    let guard = 0;
    while (cursor !== target) {
      const up = target > cursor;
      const threshold = up ? state.low + size : state.high - size;
      if (up ? threshold <= cursor : threshold >= cursor) throw new RangeError("Range Bars size is below the numeric resolution of an observed price");
      if (up ? target >= threshold : target <= threshold) {
        const nextClose = threshold;
        if (draft.length >= limit) throw new GeneratedOutputLimitError(limit, "range-bars");
        const barHigh = up ? nextClose : state.high;
        const barLow = up ? state.low : nextClose;
        draft.append(makeBar("range-bars", draft.length, source, state.unassignedStart, index, state.open, nextClose, false, barHigh, barLow, extra));
        state.unassignedStart = index + 1; state.open = nextClose; state.high = nextClose; state.low = nextClose; state.close = nextClose; cursor = nextClose;
      } else {
        state.high = Math.max(state.high, target); state.low = Math.min(state.low, target); state.close = target; cursor = target;
      }
      if (++guard > limit) throw new GeneratedOutputLimitError(limit, "range-bars");
    }
  };
  if (index > 0) observe(candle.open);
  for (const price of deterministicOhlcPath(candle)) observe(price);
}

function processPointFigure(state: PointFigureMachine, candle: Candle, index: number, source: readonly Candle[], extra: Candle | undefined, settings: Extract<FinancialTransformationSettings, { kind: "point-and-figure" }>, draft: ElementDraft): void {
  const size = settings.boxSize;
  const reversal = settings.reversalBoxes ?? 3;
  const limit = settings.maxElements ?? 1_000_000;
  if (!state.initialized) { state.initialized = true; state.top = pointAndFigureBoxIndex(candle.close, size); state.bottom = state.top; return; }
  const updateColumn = (sourceIndex: number, newTop: number, newBottom: number): void => {
    const previous = draft.get(draft.length - 1);
    if (previous?.kind !== "point-and-figure-column") return;
    draft.set(previous.displayIndex, makeColumn(previous.displayIndex, source, previous.sourceStartIndex, sourceIndex, previous.direction, newBottom, newTop, size, true, extra));
  };
  const newColumn = (nextDirection: "X" | "O", sourceIndex: number, newTop: number, newBottom: number): void => {
    if (draft.length >= limit) throw new GeneratedOutputLimitError(limit, "point-and-figure");
    const previous = draft.get(draft.length - 1);
    if (previous?.kind === "point-and-figure-column") draft.set(previous.displayIndex, { ...previous, provisional: false });
    const column = makeColumn(draft.length, source, state.unassignedStart, sourceIndex, nextDirection, newBottom, newTop, size, true, extra);
    draft.append(column);
    state.unassignedStart = sourceIndex + 1; state.direction = nextDirection; state.top = newTop; state.bottom = newBottom;
  };
  const observe = (price: number): void => {
    const box = pointAndFigureBoxIndex(price, size);
    if (state.direction === null) {
      if (box > state.top) newColumn("X", index, box, state.top + 1);
      else if (box < state.bottom) newColumn("O", index, state.bottom - 1, box);
    } else if (state.direction === "X") {
      if (box > state.top) { state.top = box; updateColumn(index, state.top, state.bottom); }
      else if (box <= state.top - reversal) newColumn("O", index, state.top - 1, box);
    } else {
      if (box < state.bottom) { state.bottom = box; updateColumn(index, state.top, state.bottom); }
      else if (box >= state.bottom + reversal) newColumn("X", index, box, state.bottom + 1);
    }
  };
  const values = (settings.source ?? "close") === "close" ? [candle.close] : deterministicOhlcPath(candle);
  for (const value of values) observe(value);
}

function updateAtr(state: AtrTracker, candle: Candle, period: number): void {
  const trueRange = state.previousClose === undefined
    ? candle.high - candle.low
    : Math.max(candle.high - candle.low, Math.abs(candle.high - state.previousClose), Math.abs(candle.low - state.previousClose));
  if (!Number.isFinite(trueRange)) throw new RangeError("ATR-derived Renko input exceeded finite price precision");
  if (state.value === undefined) {
    state.seedSum += trueRange;
    state.seedCount += 1;
    if (!Number.isFinite(state.seedSum)) throw new RangeError("ATR-derived Renko input exceeded finite price precision");
    if (state.seedCount === period) state.value = state.seedSum / period;
  } else state.value += (trueRange - state.value) / period;
  state.previousClose = candle.close;
}

function developingElement(machine: MachineState, source: readonly Candle[], sourceCount: number, settings: FinancialTransformationSettings, outputCount: number, extra?: Candle): DerivedFinancialElement | null {
  if (sourceCount === 0) return null;
  if (machine.kind === "renko" && settings.kind === "renko" && settings.showDeveloping === true && sourceCount > 1) {
    const last = source[sourceCount - 1] ?? extra;
    if (last === undefined) return null;
    const price = (settings.source ?? "close") === "close" ? last.close : deterministicOhlcPath(last).at(-1)!;
    if (Math.abs(price - machine.close) <= Number.EPSILON * Math.max(1, Math.abs(price))) return null;
    const limit = settings.maxElements ?? 1_000_000;
    if (outputCount >= limit) throw new GeneratedOutputLimitError(limit, "renko");
    return makeBar("renko", outputCount, source, machine.unassignedStart, sourceCount - 1, machine.close, price, true, undefined, undefined, extra);
  }
  if (machine.kind === "range-bars" && settings.kind === "range-bars" && settings.showDeveloping !== false && (machine.high !== machine.low || machine.unassignedStart === 0)) {
    const limit = settings.maxElements ?? 1_000_000;
    if (outputCount >= limit) throw new GeneratedOutputLimitError(limit, "range-bars");
    return makeBar("range-bars", outputCount, source, machine.unassignedStart, sourceCount - 1, machine.open, machine.close, true, machine.high, machine.low, extra);
  }
  if (machine.kind === "line-break" && settings.kind === "line-break" && settings.showDeveloping === true && sourceCount > 0) {
    const last = source[sourceCount - 1] ?? extra;
    const previousClose = source[machine.unassignedStart - 1]?.close;
    if (last !== undefined && previousClose !== undefined && last.close !== previousClose) {
      const limit = settings.maxElements ?? 1_000_000;
      if (outputCount >= limit) throw new GeneratedOutputLimitError(limit, "line-break");
      return makeBar("line-break", outputCount, source, machine.unassignedStart, sourceCount - 1, previousClose, last.close, true, undefined, undefined, extra);
    }
  }
  return null;
}

export function transformFinancialData(candles: readonly Candle[], settings: FinancialTransformationSettings): FinancialTransformationResult {
  const source = validateAndCopyCandles(candles);
  const validated = validateSettings(settings);
  return { kind: validated.kind, revision: 1, elements: transform(source, validated), sourceCount: source.length };
}

/** Return all synthetic elements whose explicit source range contains an index. */
export function derivedIndicesForSource(result: FinancialTransformationResult, sourceIndex: number): number[] {
  if (!Number.isInteger(sourceIndex) || sourceIndex < 0 || sourceIndex >= result.sourceCount) return [];
  const indices: number[] = [];
  let low = 0;
  let high = result.elements.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (result.elements[middle]!.sourceEndIndex < sourceIndex) low = middle + 1;
    else high = middle;
  }
  for (let index = low; index < result.elements.length && result.elements[index]!.sourceStartIndex <= sourceIndex; index += 1) {
    const element = result.elements[index]!;
    if (sourceIndex <= element.sourceEndIndex) indices.push(element.displayIndex);
  }
  return indices;
}

export function sourceRangeForDerived(result: FinancialTransformationResult, displayIndex: number): SourceRangeMapping | null {
  const element = result.elements[displayIndex];
  if (element === undefined || element.displayIndex !== displayIndex) return null;
  return { sourceStartIndex: element.sourceStartIndex, sourceEndIndex: element.sourceEndIndex, sourceStartTime: element.sourceStartTime, sourceEndTime: element.sourceEndTime };
}

function transform(candles: readonly Candle[], settings: FinancialTransformationSettings): DerivedFinancialElement[] {
  switch (settings.kind) {
    case "renko": return buildRenko(candles, settings);
    case "kagi": return buildKagi(candles, settings);
    case "line-break": {
      const elements = buildLineBreak(candles, settings);
      const last = candles.at(-1);
      const prior = elements.at(-1);
      if (settings.showDeveloping === true && last !== undefined && prior !== undefined && last.close !== prior.close) {
        const limit = settings.maxElements ?? 1_000_000;
        if (elements.length >= limit) throw new GeneratedOutputLimitError(limit, "line-break");
        elements.push(makeBar("line-break", elements.length, candles, prior.sourceEndIndex + 1, candles.length - 1, prior.close, last.close, true));
      }
      return elements;
    }
    case "point-and-figure": return buildPointAndFigure(candles, settings);
    case "range-bars": return buildRangeBars(candles, settings);
  }
}

function buildRenko(candles: readonly Candle[], settings: Extract<FinancialTransformationSettings, { kind: "renko" }>): DerivedBar[] {
  if (candles.length === 0) return [];
  const limit = settings.maxElements ?? 1_000_000;
  const sourceMode = settings.source ?? "close";
  const reversalBricks = settings.reversalBricks ?? 2;
  const atr = settings.brickSize === "atr" ? previousAtrValues(candles, settings.atrPeriod ?? 14) : [];
  const result: DerivedBar[] = [];
  let anchor = candles[0]!.close;
  let close = anchor;
  let direction: -1 | 0 | 1 = 0;
  let unassignedStart = 0;

  const emit = (open: number, nextClose: number, sourceIndex: number): void => {
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "renko");
    result.push(makeBar("renko", result.length, candles, unassignedStart, sourceIndex, open, nextClose, false));
    unassignedStart = sourceIndex + 1;
    close = nextClose;
  };
  const observe = (price: number, sourceIndex: number, box: number): void => {
    if (price + box === price || price - box === price) throw new RangeError("Renko brick size is below the numeric resolution of an observed price");
    const epsilon = Math.max(Number.MIN_VALUE, box * 1e-12);
    let turns = 0;
    if (direction === 0) {
      while (price >= anchor + box - epsilon) { emit(anchor, anchor + box, sourceIndex); anchor = close; direction = 1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      while (direction === 0 && price <= anchor - box + epsilon) { emit(anchor, anchor - box, sourceIndex); anchor = close; direction = -1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      return;
    }
    if (direction > 0) {
      while (price >= close + box - epsilon) { emit(close, close + box, sourceIndex); direction = 1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      if (price <= close - reversalBricks * box + epsilon) {
        const open = close - (reversalBricks - 1) * box;
        emit(open, open - box, sourceIndex);
        direction = -1;
        while (price <= close - box + epsilon) { emit(close, close - box, sourceIndex); if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      }
    } else {
      while (price <= close - box + epsilon) { emit(close, close - box, sourceIndex); direction = -1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      if (price >= close + reversalBricks * box - epsilon) {
        const open = close + (reversalBricks - 1) * box;
        emit(open, open + box, sourceIndex);
        direction = 1;
        while (price >= close + box - epsilon) { emit(close, close + box, sourceIndex); if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      }
    }
  };

  for (let index = 1; index < candles.length; index += 1) {
    const candle = candles[index]!;
    const box = settings.brickSize === "atr" ? atr[index] : settings.brickSize;
    if (box !== undefined && Number.isFinite(box) && box > 0) {
      const path = sourceMode === "close" ? [candle.close] : deterministicOhlcPath(candle);
      for (const price of path) observe(price, index, box);
    }
  }
  if (settings.showDeveloping === true && candles.length > 1) {
    const last = candles.at(-1)!;
    const price = sourceMode === "close" ? last.close : deterministicOhlcPath(last).at(-1)!;
    if (Math.abs(price - close) > Number.EPSILON * Math.max(1, Math.abs(price))) {
      if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "renko");
      result.push(makeBar("renko", result.length, candles, unassignedStart, candles.length - 1, close, price, true));
    }
  }
  return result;
}

function buildLineBreak(candles: readonly Candle[], settings: Extract<FinancialTransformationSettings, { kind: "line-break" }>): DerivedBar[] {
  const lineCount = settings.lineCount ?? 3;
  const limit = settings.maxElements ?? 1_000_000;
  if (candles.length === 0) return [];
  const result: DerivedBar[] = [makeBar("line-break", 0, candles, 0, 0, candles[0]!.open, candles[0]!.close, false)];
  let direction: -1 | 0 | 1 = Math.sign(candles[0]!.close - candles[0]!.open) as -1 | 0 | 1;
  let unassignedStart = 1;
  const maxQueue: number[] = [0];
  const minQueue: number[] = [0];
  let maxHead = 0;
  let minHead = 0;
  for (let sourceIndex = 1; sourceIndex < candles.length; sourceIndex += 1) {
    const candle = candles[sourceIndex]!;
    const cutoff = Math.max(0, result.length - lineCount);
    while (maxHead < maxQueue.length && maxQueue[maxHead]! < cutoff) maxHead += 1;
    while (minHead < minQueue.length && minQueue[minHead]! < cutoff) minHead += 1;
    const maxClose = result[maxQueue[maxHead]!]!.close;
    const minClose = result[minQueue[minHead]!]!.close;
    const close = candle.close;
    let nextDirection: -1 | 0 | 1 = direction;
    if (direction >= 0 && close > maxClose) nextDirection = 1;
    else if (direction <= 0 && close < minClose) nextDirection = -1;
    else if (direction > 0 && close < minClose) nextDirection = -1;
    else if (direction < 0 && close > maxClose) nextDirection = 1;
    else if (direction === 0 && close !== result.at(-1)!.close) nextDirection = Math.sign(close - result.at(-1)!.close) as -1 | 1;
    if (nextDirection === 0 || close === result.at(-1)!.close || (nextDirection > 0 && close <= result.at(-1)!.close) || (nextDirection < 0 && close >= result.at(-1)!.close)) continue;
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "line-break");
    result.push(makeBar("line-break", result.length, candles, unassignedStart, sourceIndex, result.at(-1)!.close, close, false));
    direction = nextDirection;
    unassignedStart = sourceIndex + 1;
    while (maxQueue.length > maxHead && result[maxQueue.at(-1)!]!.close <= close) maxQueue.pop();
    while (minQueue.length > minHead && result[minQueue.at(-1)!]!.close >= close) minQueue.pop();
    maxQueue.push(result.length - 1);
    minQueue.push(result.length - 1);
  }
  return result;
}

function buildRangeBars(candles: readonly Candle[], settings: Extract<FinancialTransformationSettings, { kind: "range-bars" }>): DerivedBar[] {
  const size = settings.range;
  const limit = settings.maxElements ?? 1_000_000;
  if (candles.length === 0) return [];
  const result: DerivedBar[] = [];
  const first = candles[0]!;
  let open = first.open;
  let high = open;
  let low = open;
  let close = open;
  let unassignedStart = 0;
  const observe = (target: number, sourceIndex: number): void => {
    let cursor = close;
    let guard = 0;
    while (cursor !== target) {
      const up = target > cursor;
      const threshold = up ? low + size : high - size;
      if (up ? threshold <= cursor : threshold >= cursor) throw new RangeError("Range Bars size is below the numeric resolution of an observed price");
      const completes = up ? target >= threshold : target <= threshold;
      if (completes) {
        const nextClose = threshold;
        if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "range-bars");
        const barHigh = up ? nextClose : high;
        const barLow = up ? low : nextClose;
        result.push(makeBar("range-bars", result.length, candles, unassignedStart, sourceIndex, open, nextClose, false, barHigh, barLow));
        unassignedStart = sourceIndex + 1;
        open = nextClose;
        high = nextClose;
        low = nextClose;
        close = nextClose;
        cursor = nextClose;
      } else {
        high = Math.max(high, target);
        low = Math.min(low, target);
        close = target;
        cursor = target;
      }
      if (++guard > limit) throw new GeneratedOutputLimitError(limit, "range-bars");
    }
  };
  for (let sourceIndex = 0; sourceIndex < candles.length; sourceIndex += 1) {
    const candle = candles[sourceIndex]!;
    if (sourceIndex > 0) observe(candle.open, sourceIndex);
    const path = deterministicOhlcPath(candle);
    for (const price of path) observe(price, sourceIndex);
  }
  if (settings.showDeveloping !== false && (high !== low || result.length === 0)) {
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "range-bars");
    result.push(makeBar("range-bars", result.length, candles, unassignedStart, candles.length - 1, open, close, true, high, low));
  }
  return result;
}

function buildPointAndFigure(candles: readonly Candle[], settings: Extract<FinancialTransformationSettings, { kind: "point-and-figure" }>): PointAndFigureColumn[] {
  if (candles.length === 0) return [];
  const size = settings.boxSize;
  const reversal = settings.reversalBoxes ?? 3;
  const limit = settings.maxElements ?? 1_000_000;
  let direction: "X" | "O" | null = null;
  let top = Math.floor(candles[0]!.close / size);
  let bottom = top;
  let unassignedStart = 0;
  const result: PointAndFigureColumn[] = [];
  const updateColumn = (sourceIndex: number, newTop: number, newBottom: number): void => {
    const previous = result.at(-1);
    if (previous === undefined) return;
    result[result.length - 1] = makeColumn(previous.displayIndex, candles, previous.sourceStartIndex, sourceIndex, previous.direction, newBottom, newTop, size, true);
  };
  const newColumn = (nextDirection: "X" | "O", sourceIndex: number, newTop: number, newBottom: number): void => {
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "point-and-figure");
    if (result.length > 0) result[result.length - 1] = { ...result.at(-1)!, provisional: false };
    result.push(makeColumn(result.length, candles, unassignedStart, sourceIndex, nextDirection, newBottom, newTop, size, true));
    unassignedStart = sourceIndex + 1;
    direction = nextDirection;
    top = newTop;
    bottom = newBottom;
  };
  const observe = (price: number, sourceIndex: number): void => {
    const box = pointAndFigureBoxIndex(price, size);
    if (direction === null) {
      if (box > top) newColumn("X", sourceIndex, box, top + 1);
      else if (box < bottom) newColumn("O", sourceIndex, bottom - 1, box);
      return;
    }
    if (direction === "X") {
      if (box > top) { top = box; updateColumn(sourceIndex, top, bottom); }
      else if (box <= top - reversal) newColumn("O", sourceIndex, top - 1, box);
    } else {
      if (box < bottom) { bottom = box; updateColumn(sourceIndex, top, bottom); }
      else if (box >= bottom + reversal) newColumn("X", sourceIndex, box, bottom + 1);
    }
  };
  for (let sourceIndex = 1; sourceIndex < candles.length; sourceIndex += 1) {
    const candle = candles[sourceIndex]!;
    const values = (settings.source ?? "close") === "close" ? [candle.close] : deterministicOhlcPath(candle);
    for (const value of values) observe(value, sourceIndex);
  }
  return result;
}

function pointAndFigureBoxIndex(price: number, size: number): number {
  const scaled = price / size;
  if (!Number.isFinite(scaled) || Math.abs(scaled) > Number.MAX_SAFE_INTEGER) throw new RangeError("Point and Figure box index is outside the safe numeric range");
  const nearest = Math.round(scaled);
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(scaled)) * 4;
  const index = Math.abs(scaled - nearest) <= tolerance ? nearest : Math.floor(scaled);
  if (!Number.isSafeInteger(index)) throw new RangeError("Point and Figure box index is outside the safe numeric range");
  return index;
}

function buildKagi(candles: readonly Candle[], settings: Extract<FinancialTransformationSettings, { kind: "kagi" }>): KagiSegment[] {
  if (candles.length < 2) return [];
  const limit = settings.maxElements ?? 1_000_000;
  const sourceMode = settings.source ?? "close";
  const result: KagiSegment[] = [];
  let direction: -1 | 0 | 1 = 0;
  let pivot = candles[0]!.close;
  let pivotIndex = 0;
  let extreme = pivot;
  let extremeIndex = 0;
  let priorHigh = pivot;
  let priorLow = pivot;
  let active: KagiSegment | null = null;
  const thresholdAt = (value: number): number => settings.reversalMode === "percent" ? Math.abs(value) * settings.reversal / 100 : settings.reversal;
  const updateActive = (sourceIndex: number, toPrice: number): void => {
    if (active === null) return;
    const thickness = direction > 0 ? toPrice > priorHigh ? "yang" : active.thickness : toPrice < priorLow ? "yin" : active.thickness;
    active = { ...active, toPrice, thickness, sourceEndIndex: sourceIndex, sourceEndTime: candles[sourceIndex]!.time, provisional: true };
  };
  const observe = (price: number, sourceIndex: number): void => {
    if (direction === 0) {
      const change = price - pivot;
      const threshold = thresholdAt(pivot);
      if (threshold > 0 && Math.abs(change) >= threshold) {
        direction = change > 0 ? 1 : -1;
        extreme = price;
        extremeIndex = sourceIndex;
        active = makeKagiSegment(result.length, candles, pivotIndex, sourceIndex, pivot, price, direction, direction > 0 && price > priorHigh ? "yang" : "yin", true);
      }
      return;
    }
    const extended = direction > 0 ? price > extreme : price < extreme;
    if (extended) {
      extreme = price;
      extremeIndex = sourceIndex;
      updateActive(sourceIndex, price);
      return;
    }
    const reversalThreshold = thresholdAt(extreme);
    const reversal = reversalThreshold > 0 && (direction > 0 ? extreme - price >= reversalThreshold : price - extreme >= reversalThreshold);
    if (!reversal || active === null) return;
    const completed = { ...active, toPrice: extreme, sourceEndIndex: extremeIndex, sourceEndTime: candles[extremeIndex]!.time, provisional: false };
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "kagi");
    result.push(completed);
    if (direction > 0) priorHigh = Math.max(priorHigh, extreme); else priorLow = Math.min(priorLow, extreme);
    pivot = extreme;
    pivotIndex = extremeIndex;
    direction = direction > 0 ? -1 : 1;
    extreme = price;
    extremeIndex = sourceIndex;
    const thickness = direction > 0 ? price > priorHigh ? "yang" : "yin" : price < priorLow ? "yin" : "yang";
    active = makeKagiSegment(result.length, candles, pivotIndex, sourceIndex, pivot, price, direction, thickness, true);
  };
  for (let sourceIndex = 1; sourceIndex < candles.length; sourceIndex += 1) {
    const candle = candles[sourceIndex]!;
    const values = sourceMode === "close" ? [candle.close] : deterministicOhlcPath(candle);
    for (const price of values) observe(price, sourceIndex);
  }
  const finalActive = active as KagiSegment | null;
  if (finalActive !== null) {
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "kagi");
    result.push({ ...finalActive, toPrice: extreme, sourceEndIndex: extremeIndex, sourceEndTime: candles[extremeIndex]!.time, provisional: true });
  }
  return result;
}

function previousAtrValues(candles: readonly Candle[], period: number): Array<number | undefined> {
  const output: Array<number | undefined> = Array(candles.length);
  let priorClose: number | undefined;
  let count = 0;
  let sum = 0;
  let atr: number | undefined;
  for (let index = 0; index < candles.length; index += 1) {
    output[index] = atr;
    const candle = candles[index]!;
    const tr = priorClose === undefined ? candle.high - candle.low : Math.max(candle.high - candle.low, Math.abs(candle.high - priorClose), Math.abs(candle.low - priorClose));
    if (!Number.isFinite(tr)) throw new RangeError("ATR-derived Renko input exceeded finite price precision");
    if (atr === undefined) {
      sum += tr;
      count += 1;
      if (!Number.isFinite(sum)) throw new RangeError("ATR-derived Renko input exceeded finite price precision");
      if (count === period) atr = sum / period;
    } else atr += (tr - atr) / period;
    priorClose = candle.close;
  }
  return output;
}

function deterministicOhlcPath(candle: Candle): number[] {
  return candle.close >= candle.open ? [candle.open, candle.low, candle.high, candle.close] : [candle.open, candle.high, candle.low, candle.close];
}

function makeBar(transform: DerivedBar["transform"], displayIndex: number, candles: readonly Candle[], start: number, end: number, open: number, close: number, provisional: boolean, explicitHigh?: number, explicitLow?: number, extra?: Candle): DerivedBar {
  const sourceStartIndex = Math.max(0, Math.min(start, end));
  const sourceEndIndex = Math.max(sourceStartIndex, end);
  const high = explicitHigh ?? Math.max(open, close);
  const low = explicitLow ?? Math.min(open, close);
  if (![open, high, low, close].every(Number.isFinite)) throw new RangeError("Transformation arithmetic exceeded finite price precision");
  const startTime = candles[sourceStartIndex]?.time ?? extra?.time;
  const endTime = candles[sourceEndIndex]?.time ?? extra?.time;
  if (startTime === undefined || endTime === undefined) throw new RangeError("Transformation source mapping is outside available input");
  return {
    kind: "bar", transform, displayIndex,
    sourceStartIndex, sourceEndIndex,
    sourceStartTime: startTime,
    sourceEndTime: endTime,
    open, high, low, close,
    direction: close > open ? 1 : close < open ? -1 : 0,
    provisional,
  };
}

function makeKagiSegment(displayIndex: number, candles: readonly Candle[], start: number, end: number, fromPrice: number, toPrice: number, direction: -1 | 1, thickness: "yin" | "yang", provisional: boolean, extra?: Candle): KagiSegment {
  const startIndex = Math.max(0, Math.min(start, end));
  const endIndex = Math.max(startIndex, end);
  if (![fromPrice, toPrice].every(Number.isFinite)) throw new RangeError("Kagi arithmetic exceeded finite price precision");
  const startTime = candles[startIndex]?.time ?? extra?.time;
  const endTime = candles[endIndex]?.time ?? extra?.time;
  if (startTime === undefined || endTime === undefined) throw new RangeError("Kagi source mapping is outside available input");
  return { kind: "kagi-segment", displayIndex, sourceStartIndex: startIndex, sourceEndIndex: endIndex, sourceStartTime: startTime, sourceEndTime: endTime, fromPrice, toPrice, direction, thickness, provisional };
}

function makeColumn(displayIndex: number, candles: readonly Candle[], start: number, end: number, direction: "X" | "O", bottomBox: number, topBox: number, boxSize: number, provisional: boolean, extra?: Candle): PointAndFigureColumn {
  const startIndex = Math.max(0, Math.min(start, end));
  const endIndex = Math.max(startIndex, end);
  const boxCount = topBox - bottomBox + 1;
  if (!Number.isSafeInteger(bottomBox) || !Number.isSafeInteger(topBox) || !Number.isFinite(boxSize) || boxSize <= 0 || !Number.isSafeInteger(boxCount) || boxCount < 1 || !Number.isFinite(bottomBox * boxSize) || !Number.isFinite(topBox * boxSize)) throw new RangeError("Point and Figure output exceeded the safe numeric range");
  const startTime = candles[startIndex]?.time ?? extra?.time;
  const endTime = candles[endIndex]?.time ?? extra?.time;
  if (startTime === undefined || endTime === undefined) throw new RangeError("Point and Figure source mapping is outside available input");
  return { kind: "point-and-figure-column", displayIndex, sourceStartIndex: startIndex, sourceEndIndex: endIndex, sourceStartTime: startTime, sourceEndTime: endTime, direction, bottomBox, topBox, boxSize, boxCount, provisional };
}

function validateSettings(settings: FinancialTransformationSettings): FinancialTransformationSettings {
  if (typeof settings !== "object" || settings === null || !["renko", "kagi", "line-break", "point-and-figure", "range-bars"].includes((settings as { kind?: string }).kind ?? "")) throw new TypeError("A supported financial transformation kind is required");
  const limit = settings.maxElements ?? 1_000_000;
  if (!Number.isInteger(limit) || limit < 1 || limit > 5_000_000) throw new RangeError("maxElements must be an integer from 1 through 5,000,000");
  const period = settings.kind === "renko" ? settings.atrPeriod ?? 14 : 14;
  if (settings.kind === "renko" && settings.brickSize !== "atr" && (!Number.isFinite(settings.brickSize) || settings.brickSize <= 0)) throw new RangeError("Renko brickSize must be positive or 'atr'");
  if (settings.kind === "renko" && settings.brickSize === "atr" && (!Number.isInteger(period) || period < 1 || period > 100_000)) throw new RangeError("Renko ATR period must be an integer from 1 through 100,000");
  if (settings.kind === "renko" && settings.reversalBricks !== undefined && settings.reversalBricks !== 1 && settings.reversalBricks !== 2) throw new RangeError("Renko reversalBricks must be 1 or 2");
  if (settings.kind === "kagi" && (!Number.isFinite(settings.reversal) || settings.reversal <= 0 || (settings.reversalMode === "percent" && settings.reversal > 100))) throw new RangeError("Kagi reversal must be positive; percentage reversal cannot exceed 100");
  if (settings.kind === "kagi" && settings.reversalMode !== undefined && settings.reversalMode !== "absolute" && settings.reversalMode !== "percent") throw new RangeError("Kagi reversalMode must be 'absolute' or 'percent'");
  if (settings.kind === "line-break" && settings.lineCount !== undefined && (!Number.isInteger(settings.lineCount) || settings.lineCount < 1 || settings.lineCount > 10_000)) throw new RangeError("Line Break lineCount must be an integer from 1 through 10,000");
  if (settings.kind === "point-and-figure" && (!Number.isFinite(settings.boxSize) || settings.boxSize <= 0 || (settings.reversalBoxes !== undefined && (!Number.isInteger(settings.reversalBoxes) || settings.reversalBoxes < 1 || settings.reversalBoxes > 100_000)))) throw new RangeError("Point and Figure requires a positive box size and an integer reversal count");
  if (settings.kind === "range-bars" && (!Number.isFinite(settings.range) || settings.range <= 0)) throw new RangeError("Range Bars range must be a positive finite number");
  if ("source" in settings && settings.source !== undefined && settings.source !== "close" && settings.source !== "high-low") throw new RangeError("Transformation source must be 'close' or 'high-low'");
  if ("showDeveloping" in settings && settings.showDeveloping !== undefined && typeof settings.showDeveloping !== "boolean") throw new TypeError("showDeveloping must be Boolean");
  return { ...settings, maxElements: limit } as FinancialTransformationSettings;
}

function validateAndCopyCandles(candles: readonly Candle[]): Candle[] {
  const copy = candles.map(validateCandle);
  for (let index = 1; index < copy.length; index += 1) if (copy[index]!.time <= copy[index - 1]!.time) throw new Error("Transformation input timestamps must be strictly ascending");
  return copy;
}

function validateCandle(candle: Candle): Candle {
  if (!Number.isSafeInteger(candle.time) || ![candle.open, candle.high, candle.low, candle.close].every(Number.isFinite)) throw new TypeError("Transformation input requires finite OHLC values and an integer UTC millisecond timestamp");
  if (candle.high < Math.max(candle.open, candle.close) || candle.low > Math.min(candle.open, candle.close) || candle.high < candle.low) throw new RangeError("Transformation candle has inconsistent OHLC relationships");
  if (candle.volume !== undefined && (!Number.isFinite(candle.volume) || candle.volume < 0)) throw new RangeError("Transformation candle volume must be finite and non-negative");
  return { time: candle.time, open: candle.open, high: candle.high, low: candle.low, close: candle.close, ...(candle.volume === undefined ? {} : { volume: candle.volume }) };
}
