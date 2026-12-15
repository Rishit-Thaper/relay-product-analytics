# Sample storefront

**Source** [storefront feature](../../apps/dashboard/src/features/storefront/) and [sample fixture](../../apps/dashboard/src/features/analytics/sample-events.ts)

The storefront shows a sample product and sends `product_viewed`, `checkout_started`, and `purchase_completed` in that order. It imports the packaged SDK from the local workspace, uses a project ID when launched from that project's settings, and waits for acceptance at each step. The project key can be pasted or carried in same-tab session storage. The demo performs no payment.

The storefront uses `/v1/events/batch` on the dashboard origin. Next.js rewrites that request to NestJS. The dashboard's signed-out sample fixture is separate and is never sent to a connected project.

To verify, create a project, open the storefront from settings, perform all three actions, and return to Events. After the worker publishes the batch, the feed and user journey should show the same three events.
