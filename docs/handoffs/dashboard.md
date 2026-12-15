# Dashboard

**Source** [dashboard feature](../../apps/dashboard/src/features/dashboard/), [project hooks](../../apps/dashboard/src/features/projects/hooks/), and [theme](../../apps/dashboard/src/theme/)

The root Next.js page renders a client shell. Its features own their form schemas and TanStack Query hooks. Query keys live in the shared factory. Project mutations invalidate list queries. Feed queries poll every 10 seconds for the selected project, or every second while batches are pending. Report keys include the project and applied filters. Authentication and authorization live at the API boundary regardless of client state.

The shell chooses a dashboard view and selected project. The Events view renders search, type filters, sort direction, ingestion status, details, and actor navigation. Project settings displays a just-issued key and can hand it into the storefront in the same tab. Browser storage only remembers the project selection and demo key, which has write-only ingestion scope.

Verify a fresh sign-up, project creation, event refresh and filtering, report navigation, actor inspection, project switching, and sign-out. The sample indicator should stay visible when using the signed-out fixture.
