# Analytics module

**Source** [NestJS analytics feature](../../src/modules/features/analytics/) and [dashboard analytics feature](../../apps/dashboard/src/features/analytics/)

Each route authenticates the account and checks ownership through the projects service. The repository holds the parameterized SQL. Its queries read published `events`, so staging rows never enter a report.

- A trend counts the selected event by UTC calendar day and includes zero-count dates.
- A funnel counts unique actors through two or three ordered steps. The first step in range anchors the attempt. Later steps must have strictly later occurrence timestamps and finish within an inclusive, configurable 1–168 hour deadline. Additional events between steps are allowed.
- A journey selects the latest 100 project events for an actor and returns them in occurrence order. The event ID resolves ties in the timeline. The UI marks when a later-occurring event was received before the prior event.

The report date range is inclusive and limited to 90 UTC days. The conversion window can extend beyond the last day. The sample fixture yields 4 → 3 → 2. The API suite verifies late arrival, timestamp ties, repeat attempts, cross-project isolation, and the deadline. The [report benchmark](../../scripts/benchmark.cjs) imports the same SQL.
