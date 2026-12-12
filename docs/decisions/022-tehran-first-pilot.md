# 022 · Tehran first pilot

The owner approved a smaller first delivery on 2026-12-11. The pilot covers browsing a small reviewed Tehran catalog, generating a deterministic single-venue visit for adults, and saving or removing it in the same guest browser.

The visitor enters a Tehran date, a time window for being at the venue, the number of adults and the group's admission budget. The pilot supports groups of up to eight adults. The backend checks that one reviewed venue fits the window, capacity and exact IRR budget. The outing starts and ends at the venue. Transport, food and accommodation fall outside the pilot contract. Catalog entries require exact known prices, venue evidence, verified availability and Tehran geography. Evidence must cover the entire visit and be reviewed within seven days of departure. The catalog starts empty until reviewed data is supplied. Labeled synthetic data is for development and tests.

Work continues from the verified Foundation. The pilot uses its guest identity, HTTP origin and cache protections, database and CI. The small catalog is manually reviewed for the pilot. Planning is synchronous and deterministic. Saving reevaluates the preview against current evidence, verifies the preview token, and stores an immutable owner-scoped snapshot. This first delivery defers automated ingestion, AI, multi-stop and multi-day planning, further cities and events, personalized recommendations, feedback and revision. The broader implementation plan and acceptance matrix remain the backlog for those capabilities.

Implement and verify one complete slice. Run scoped checks during editing, then one combined quality, PostgreSQL, browser and image gate at the merge boundary. Review the pilot's complete flow at 320px and desktop in light and dark. Production data approval and deployed evidence remain separate launch gates.

1. Reuse the Persian shell and reduce navigation to discovery, planning and saved visits.
2. Validate the curated input and deterministic planner with budget, time, capacity and geography cases.
3. Use a single additive migration for owner-scoped saved plans and exercise clean and upgrade databases.
4. Wire public discovery, private preview, and owner-only save, list and delete through the shared HTTP boundary.
5. Exercise the end-to-end fixture flow and protected responses before merge.
