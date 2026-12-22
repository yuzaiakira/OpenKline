# Chart axis and visual options public API baseline adoption

Status: **ADOPTED for additive-only strict-gate recovery**

This record covers the public Core additions required to make the chart
renderer visually configurable without hardcoding the example’s appearance into
the engine. It follows the existing additive baseline policy in
`docs/reviews/public-api-baseline-adoption-phase-16-4-5.md`.

## Evidence before adoption

| Check | Result |
| --- | --- |
| `npm run api:diagnostics` | `PASS_ADDITIVE_REVIEW_REQUIRED`; zero removals, root-export changes, or structural findings |
| `npm run api:check` | Strict hash mismatch for the newly added `AxisLabelFormat` and optional `SeriesStyle.axisLabelFormat` before this adoption |
| Core/unit suite | 474 passed, 0 failed |

## Adopted additive contract

- `PriceScaleOptions.axisTickCount?: number` and the matching workspace/chart
  configuration field let hosts request a bounded price-axis density. Existing
  callers that omit the option retain the previous default behavior.
- `TimeAxisTickOptions.showYear?: boolean` lets the renderer suppress a year
  on same-year ranges while retaining it for cross-year ranges. Existing
  callers that omit it retain the formatter’s default behavior.
- `AxisLabelFormat = "standard" | "compact"` and the optional
  `SeriesStyle.axisLabelFormat?: AxisLabelFormat` let secondary series choose
  compact K/M/B axis labels without changing raw values or the default price
  axis. Existing callers that omit the option retain standard labels.
- `formatTimeTick` now honors the explicit year-display option; this is a
  behavior extension for the existing runtime helper, not a signature or
  export removal.
- The example consumes `axisTickCount: 24` only for its main price pane and
  `axisLabelFormat: "compact"` only for its volume series; the generic Core
  defaults and other series remain unchanged.

No root exports were removed or renamed, no required public properties were
introduced, and existing serialized workspaces remain valid when the new
optional fields are absent.

## Procedure

```bash
npm run build
npm run api:diagnostics
npm run api:inventory -- --write-baseline
npm run api:check
```

The refreshed baseline records the adopting revision and is a strict hash
baseline, not a release or support guarantee.
