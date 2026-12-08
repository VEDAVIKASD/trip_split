# December 8 engineering report

Baseline commit: `daf96336d3588c841fb17d508ea40832ef1f308b`. The 95.92 score belongs to the earlier submission.

## Changes and measurements

- The workspace composition file went from 1,967 to 1,461 lines. Expense details, trip settings and settlement now have separate typed components. Currency parsing, allocation and settlement have pure modules with compatible exports.
- An initial desktop audit found missing landmarks and insufficient contrast on selected routes and navigation. Expanded testing found small timeline controls, overlapping route markers and mobile tables inaccessible to keyboard scrolling. The accessibility script exercises ten rendered views at two widths in both themes. Automated scans complement manual keyboard checks.
- The two-profile hosted test created an independent trip, joined by invite, added a route stop and a shared expense and checked a 500.00 balance. The owner must receive the membership revision before the next edit. The test allows the supported polling fallback, so it does not measure WebSocket-only latency.
- The public deployment returned HTTP 200 and served CSP base/object/frame/form directives, HSTS, nosniff, referrer and permissions policies. The production npm audit reported zero known advisories at inspection time.
- Browser tests cover desktop and phone layouts, keyboard skip navigation, expense-dialog focus restoration, route reordering controls, mapped stop insertion and geocoder failure. Database tests run the migrations in PGlite. The new accounting test spans 75 combinations of group size and expense amount.

## Deployment and rollback

Main deploys automatically through Vercel. Preserve the two existing production Supabase environment variables. These commits introduce no schema migration. To roll back this upgrade, redeploy the Vercel deployment associated with the baseline commit, then revert the upgrade commits in reverse order to align main.

## Outstanding verification

Numeric line coverage, manual assistive-technology certification and a full workspace redesign are outside the verified results of this release. The automated accessibility matrix uses the standalone demo. Hosted collaboration is checked separately.
