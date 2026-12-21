const MAX_ACTIVE_CONTEXTS = 4;
let activeContexts = 0;

/** Keep a page's WebGL2 use bounded so one chart cannot exhaust browser contexts. */
export const webGlContextPool = {
  acquire(): boolean {
    if (activeContexts >= MAX_ACTIVE_CONTEXTS) return false;
    activeContexts += 1;
    return true;
  },
  release(): void { activeContexts = Math.max(0, activeContexts - 1); },
  get active(): number { return activeContexts; },
  get limit(): number { return MAX_ACTIVE_CONTEXTS; },
};
