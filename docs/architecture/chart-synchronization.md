# Chart synchronization architecture

`ChartSynchronizationController` is a core, browser-framework-neutral adapter
around existing Chart APIs:

```text
Chart A events ──UTC time/range──> synchronization controller
                                      │
                                      ├──> Chart B public setters
                                      └──> Chart C public setters
```

The controller never reads or mutates a `CandleStore`, does not copy series,
and does not assume matching bar indexes. `Chart.setCrosshairAtTime()` performs
nearest-visible-bar selection. `Chart.getVisibleTimeRange()` converts the
source's current viewport to UTC boundaries, while each target's
`setVisibleTimeRange()` applies its own clamping and replay cutoff.

Each registration owns five event unsubscriptions. A per-channel reentrancy
guard prevents target setters from echoing back into the source, and per-target
last-value caches avoid repeated rendering. Data updates and replay transitions
invalidate those caches because the same UTC request may resolve differently
after a correction, symbol switch, or replay boundary. `chartDestroy` removes
the registration automatically. `destroy()` removes all remaining listeners.

Every registration has an identity generation and an active flag. The returned
unregister function closes only the registration it created, so a delayed
cleanup from a removed chart cannot unregister a replacement using the same
stable ID. Subscription setup rolls back any earlier listeners if a later
subscription fails. Removal and controller destruction attempt every owned
unsubscribe even when one cleanup callback throws. Propagation iterates a
registration snapshot and records a target cache value only after the current
registration accepted the update.

Registration does not synchronize symbol, timeframe, price scales, data, or
workspace state. Different data coverage is resolved by each target Chart's
existing nearest-time and range-clamping behavior. Empty ranges and replay
limits remain target-owned.

The private Next.js Studio uses this controller for crosshair and viewport
events. Its symbol/timeframe switches and nested workspace persistence remain
host concerns, so the core API stays usable without React, Next.js, or a
backend.
