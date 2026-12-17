# 023 · Pilot planning and public accounts

The owner approved a Jalali date popup, optional time-of-day selection, a separate result screen, and real public accounts for the Tehran pilot. This extends [ADR 022](022-tehran-first-pilot.md). Its catalog evidence rules and deterministic budget, geography and time checks still apply.

The form sends a Tehran local date and translates morning, afternoon and night to 06:00–12:00, 12:00–18:00 and 18:00–23:59. An unrestricted selection sends 00:00–23:59, the existing endpoint's maximum same-day window. The separate results page keeps the current tab's draft across reload and supports editing it. The save endpoint still revalidates the venue, constraint inputs and preview ownership.

The public word “ورود” opens `/account`. Public accounts use a username and password and have their own cookie, session records and plan ownership. A guest can continue to plan and save. Registration adopts saved visits from an active guest session in that browser. Signing in to an existing account leaves anonymous visits in their independent browser session, where they are accessible after signing out. Existing local Users and the OIDC admin realm remain independent. Email, password recovery and account management beyond sign-in and sign-out are deferred.

Acceptance covers Jalali selection via keyboard and pointer, 320px and desktop in light and dark, no-fit and edit flows, persistence and save in the result route, account authentication and account/guest isolation against PostgreSQL. Live catalog and deployment evidence remain Q-02 and Q-01 respectively.
