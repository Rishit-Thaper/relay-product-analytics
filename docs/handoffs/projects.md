# Projects module

**Source** [projects feature](../../src/modules/features/projects/)

The controller exposes project creation, listing, key rotation, and the recent-events feed. The owner is resolved from the session guard. The service generates a project ingestion key on create or rotate, and the repository stores its hash. Only create and rotate responses expose the new key. Rotation replaces the hash immediately.

Project queries always include the owner or follow an ownership check. An inaccessible project returns `404`. Reports reuse the project service's ownership check. The recent feed reads published events ordered by receipt time and event ID. Its PostgreSQL query returns the events and pending and failed batch counts in one snapshot. The dashboard requests 25 rows and the API accepts a limit from 1 to 100.

Verify that a second owner cannot read or rotate another project, and that a previously rotated key cannot submit events.
