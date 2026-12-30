interface PrepareRequest {
  readonly id: number;
  readonly count: number;
  readonly seed: number;
  readonly profile: "trend" | "sideways" | "volatile" | "sparse";
  readonly multiplier: number;
  readonly interval: number;
}

interface PreparedColumns {
  readonly times: Float64Array;
  readonly opens: Float64Array;
  readonly highs: Float64Array;
  readonly lows: Float64Array;
  readonly closes: Float64Array;
  readonly volumes: Uint16Array;
}

const workerScope = self as unknown as {
  addEventListener(type: "message", listener: (event: MessageEvent<PrepareRequest>) => void): void;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

workerScope.addEventListener("message", (event) => {
  void prepare(event.data);
});

async function prepare(request: PrepareRequest): Promise<void> {
  const { count, id } = request;
  const times = new Float64Array(count);
  const opens = new Float64Array(count);
  const highs = new Float64Array(count);
  const lows = new Float64Array(count);
  const closes = new Float64Array(count);
  const volumes = new Uint16Array(count);
  let state = request.seed >>> 0;
  let close = 78 + (request.seed % 17);
  for (let index = 0; index < count; index += 1) {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    const changeRandom = state / 0x1_0000_0000;
    const change = (changeRandom - 0.49) * (request.profile === "volatile" ? 5.2 : request.profile === "sideways" ? 1.15 : 2.2) + (request.profile === "trend" ? 0.11 : 0);
    const open = close;
    close = Math.max(2, open + change);
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    const spread = 0.2 + state / 0x1_0000_0000 * (request.profile === "volatile" ? 4 : 1.4);
    const high = Math.max(open, close) + spread;
    const low = Math.min(open, close) - spread;
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    times[index] = Date.UTC(2025, 0, 3) + index * request.interval + (request.profile === "sparse" && index > 0 && index % 20 === 0 ? request.interval * 2 : 0);
    opens[index] = open * request.multiplier;
    highs[index] = high * request.multiplier;
    lows[index] = low * request.multiplier;
    closes[index] = close * request.multiplier;
    volumes[index] = Math.round(300 + state / 0x1_0000_0000 * 900);
    if ((index + 1) % 25_000 === 0) {
      workerScope.postMessage({ id, type: "progress", completed: index + 1, total: count }, []);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  const columns: PreparedColumns = { times, opens, highs, lows, closes, volumes };
  workerScope.postMessage({ id, type: "ready", columns }, [times.buffer, opens.buffer, highs.buffer, lows.buffer, closes.buffer, volumes.buffer]);
}
