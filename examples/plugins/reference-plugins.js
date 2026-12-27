const apiVersion = 1;

export function createCloseOffsetIndicatorPlugin() {
  return {
    metadata: {
      id: "example.close-offset",
      name: "Close Offset Indicator",
      version: "1.0.0",
      apiVersion,
      description: "A small parameterized line indicator owned by one chart plugin installation.",
      hostVersionRange: "^0.1.0",
    },
    setup(context) {
      return context.indicators.register({
        metadata: {
          id: "EXAMPLE_CLOSE_OFFSET",
          name: "Close Offset",
          version: 1,
          description: "Close plus a finite fixed offset.",
          parameters: [{ name: "offset", type: "number", required: true, min: -100_000, max: 100_000, defaultValue: 1 }],
          outputs: [{ id: "value", title: "Close Offset", kind: "line" }],
        },
        validateParameters(parameters) {
          if (typeof parameters !== "object" || parameters === null || typeof parameters.offset !== "number"
            || !Number.isFinite(parameters.offset) || Math.abs(parameters.offset) > 100_000) {
            throw new Error("offset must be a finite number between -100000 and 100000");
          }
          return { offset: parameters.offset };
        },
        calculate(input, parameters) {
          return {
            indicatorId: "EXAMPLE_CLOSE_OFFSET",
            parameters: { offset: parameters.offset },
            outputs: [{
              id: "value",
              title: "Close Offset",
              kind: "line",
              points: input.map((candle) => {
                const value = candle.close + parameters.offset;
                return { time: candle.time, value: Number.isFinite(value) ? value : null };
              }),
            }],
          };
        },
      });
    },
  };
}

export function createMarkerDrawingPlugin() {
  return {
    metadata: {
      id: "example.marker-drawing",
      name: "Price Marker Drawing",
      version: "1.0.0",
      apiVersion,
      description: "A one-anchor marker tool registered through the plugin drawing capability.",
    },
    setup(context) {
      return context.drawings.register({
        type: "example-price-marker",
        name: "Example Price Marker",
        category: "annotation",
        minPoints: 1,
        maxPoints: 1,
        anchorCreation: "click",
        validate(snapshot) {
          if (snapshot.points.length !== 1 || !Number.isFinite(snapshot.points[0]?.time) || !Number.isFinite(snapshot.points[0]?.price)) {
            throw new Error("Example price marker requires one finite point");
          }
        },
        getGeometry(snapshot, converter) {
          const anchor = snapshot.points[0];
          if (anchor === undefined) return [];
          return [{ kind: "ellipse", cx: converter.xForTime(anchor.time), cy: converter.yForPrice(anchor.price), rx: 5, ry: 5 }];
        },
        hitTest(snapshot, x, y, converter, _bounds, tolerance) {
          const anchor = snapshot.points[0];
          if (anchor === undefined) return -1;
          const dx = x - converter.xForTime(anchor.time);
          const dy = y - converter.yForPrice(anchor.price);
          return Math.hypot(dx, dy) <= tolerance + 5 ? 0 : -1;
        },
      });
    },
  };
}

export function createGuideOverlayPlugin() {
  return {
    metadata: {
      id: "example.guide-overlay",
      name: "Guide Overlay",
      version: "1.0.0",
      apiVersion,
      description: "A pane-clipped overlay built from the host's line command model.",
    },
    setup(context) {
      return context.overlays.register({
        id: "example-guide-overlay",
        title: "Example Guide",
        zIndex: 20,
        render(renderContext) {
          const pane = renderContext.pane();
          if (pane === undefined) return [];
          const y = pane.top + Math.min(24, Math.max(12, (pane.bottom - pane.top) * 0.1));
          return [{ kind: "line", from: { x: pane.left, y }, to: { x: pane.right, y }, color: "#d2a84e", lineWidth: 1, dash: [4, 3] }];
        },
      });
    },
  };
}

export function createPersistentCommandPlugin() {
  return {
    metadata: {
      id: "example.preferences",
      name: "Persistent Preferences and Command",
      version: "1.0.0",
      apiVersion,
      description: "Stores a small setting in workspace JSON and exposes a command with a keyboard shortcut.",
    },
    setup(context) {
      const currentCount = context.state.get("runCount");
      if (typeof currentCount !== "number" || !Number.isSafeInteger(currentCount) || currentCount < 0) context.state.set("runCount", 0);
      if (context.state.get("accent") === undefined) context.state.set("accent", "#d2a84e");
      context.commands.register({
        id: "example.preferences.cycle",
        title: "Cycle example accent",
        description: "Updates the plugin-owned persistent accent setting.",
        shortcut: "Ctrl+Shift+E",
        execute() {
          const count = context.state.get("runCount") ?? 0;
          const next = count + 1;
          context.state.set("runCount", next);
          context.state.set("accent", next % 2 === 0 ? "#d2a84e" : "#58a6a6");
          return context.state.snapshot();
        },
      });
      context.events.on("themeChange", (event) => context.state.set("lastTheme", event.theme));
    },
  };
}

export function createPaletteDependencyPlugin() {
  return {
    metadata: {
      id: "example.palette-base",
      name: "Palette Base Capability",
      version: "1.2.0",
      apiVersion,
      description: "Dependency target for the dependent plugin example.",
    },
    setup(context) {
      context.state.set("accent", "#d2a84e");
    },
  };
}

export function createDependentCommandPlugin() {
  return {
    metadata: {
      id: "example.palette-command",
      name: "Palette Command",
      version: "1.0.0",
      apiVersion,
      description: "A command plugin with an explicit required dependency.",
      dependencies: [{ id: "example.palette-base", version: "^1.2.0" }],
    },
    setup(context) {
      context.commands.register({
        id: "example.palette-command.report",
        title: "Report palette dependency",
        execute: () => ({ dependency: "example.palette-base", accent: context.state.get("accent") ?? "#d2a84e" }),
      });
    },
  };
}

export function createFailingExamplePlugin() {
  return {
    metadata: {
      id: "example.activation-failure",
      name: "Activation Rollback Demonstration",
      version: "1.0.0",
      apiVersion,
      description: "Intentionally fails after registration to demonstrate rollback and error reporting.",
    },
    setup(context) {
      context.overlays.register({ id: "example-rollback-overlay", title: "Rollback demo", render: () => [] });
      throw new Error("Intentional activation failure for the fixture");
    },
  };
}
