import type { Candle } from "../types.js";
import { calculateAnchoredVwap, type AnchoredVwapPriceSource } from "../volume-analytics.js";
import { IndicatorValidationError, type IndicatorDefinition, type IndicatorIncrementalContext, type IndicatorIncrementalUpdate, type IndicatorPoint } from "./types.js";
import { point } from "./math.js";

export interface AnchoredVwapParameters extends Record<string, unknown> {
  anchorTime: number;
  priceSource: AnchoredVwapPriceSource;
}

/** Built-in causal Anchored VWAP indicator backed by the public calculator. */
export const anchoredVwapDefinition: IndicatorDefinition<AnchoredVwapParameters> = {
  metadata: {
    id: "ANCHORED_VWAP",
    name: "Anchored VWAP",
    version: 1,
    description: "Causal volume-weighted average price from an inclusive UTC anchor.",
    category: "volume",
    overlay: true,
    parameters: [
      { name: "anchorTime", type: "integer", required: true, min: 0 },
      { name: "priceSource", type: "enum", required: true, values: ["typical", "close"] },
    ],
    outputs: [{ id: "value", title: "Anchored VWAP", kind: "line" }],
  },
  validateParameters: (parameters) => {
    if (typeof parameters !== "object" || parameters === null) {
      throw new IndicatorValidationError("ANCHORED_VWAP requires anchorTime and priceSource");
    }
    const record = parameters as Record<string, unknown>;
    if (!Number.isSafeInteger(record.anchorTime) || (record.anchorTime as number) < 0) {
      throw new IndicatorValidationError("ANCHORED_VWAP anchorTime must be a non-negative safe integer timestamp");
    }
    const priceSource = record.priceSource ?? "typical";
    if (priceSource !== "typical" && priceSource !== "close") {
      throw new IndicatorValidationError("ANCHORED_VWAP priceSource must be 'typical' or 'close'");
    }
    return { anchorTime: record.anchorTime as number, priceSource };
  },
  calculate: (input: readonly Candle[], parameters: AnchoredVwapParameters) => {
    const result = calculateAnchoredVwap(input, parameters);
    return {
      indicatorId: "ANCHORED_VWAP",
      parameters: { ...parameters },
      outputs: [{
        id: "value",
        title: "Anchored VWAP",
        kind: "line" as const,
        points: result.points.map((point) => ({ time: point.time, value: point.value })),
      }],
    };
  },
  calculateIncremental: appendAnchoredVwap,
  incrementalInputLength: () => 0,
  initializeIncrementalState: initializeAnchoredVwapState,
};

interface AnchoredVwapState {
  weightedAverage: number | null;
  cumulativeVolume: number;
}

function initializeAnchoredVwapState(input: readonly Candle[], parameters: AnchoredVwapParameters): AnchoredVwapState {
  let state: AnchoredVwapState = { weightedAverage: null, cumulativeVolume: 0 };
  for (const candle of input) state = advanceAnchoredVwap(state, candle, parameters);
  return state;
}

function appendAnchoredVwap(context: IndicatorIncrementalContext<AnchoredVwapParameters>): IndicatorIncrementalUpdate | undefined {
  const output = context.previousResult.outputs[0];
  if (output === undefined || typeof context.previousState !== "object" || context.previousState === null) return undefined;
  const state = advanceAnchoredVwap(context.previousState as AnchoredVwapState, context.candle, context.parameters);
  if (context.candle.time >= context.parameters.anchorTime) {
    (output.points as IndicatorPoint[]).push(point(context.candle.time, state.weightedAverage));
  }
  return { result: context.previousResult, state };
}

function advanceAnchoredVwap(state: AnchoredVwapState, candle: Candle, parameters: AnchoredVwapParameters): AnchoredVwapState {
  if (candle.time < parameters.anchorTime) return state;
  const volume = candle.volume !== undefined && Number.isFinite(candle.volume) && candle.volume > 0 ? candle.volume : 0;
  if (volume === 0) return state;
  const price = parameters.priceSource === "close" ? candle.close : (candle.high + candle.low + candle.close) / 3;
  const weightedAverage = state.weightedAverage === null
    ? price
    : weightedAverageOf(state.weightedAverage, state.cumulativeVolume, price, volume);
  const cumulativeVolume = safeAdd(state.cumulativeVolume, volume);
  return { weightedAverage, cumulativeVolume };
}

function weightedAverageOf(oldAverage: number, oldVolume: number, nextPrice: number, nextVolume: number): number {
  const scale = Math.max(oldVolume, nextVolume, 1);
  const oldWeight = oldVolume / scale;
  const nextWeight = nextVolume / scale;
  const denominator = oldWeight + nextWeight;
  if (!(denominator > 0) || !Number.isFinite(denominator)) return nextPrice;
  const average = oldAverage * (oldWeight / denominator) + nextPrice * (nextWeight / denominator);
  return Number.isFinite(average) ? average : nextPrice;
}

function safeAdd(left: number, right: number): number {
  const sum = left + right;
  return Number.isFinite(sum) ? sum : Number.MAX_VALUE;
}
