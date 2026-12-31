# Testing

## Automated

```bash
npm run build      # type check and production build
npm test           # journal calculations (Node 22.18 or newer)
npm run test:rls   # isolation and role tests on a throwaway PostgreSQL
```

`test:rls` needs PostgreSQL 15 or newer and a non-root user. Set `PGBIN` if the binaries are not in `/usr/lib/postgresql/16/bin`. It covers 46 checks, including trader isolation, self-promotion attempts, admin limits, suspension and anonymous access.

## End-to-end run, 30 Dec 2026

Run once against local PostgreSQL 16, Supabase Auth 2.167, PostgREST 12.2.3 and the `create-trader` function under Deno, driven by a headless browser. All passed:

- Wrong password rejected; admin and trader login; logout
- Admin creates, edits, searches, suspends and reactivates traders; duplicate email shows an error
- Trader cannot open admin pages, call the admin function, promote themselves or list other profiles
- Profile and theme saved; suspended account blocked
- Password recovery and login with the new password
- No horizontal overflow at 360, 390 and 820 px

## Phase 2 end-to-end run, 30 Dec 2026

Run against the same local services plus Supabase Storage. All passed, and the Phase 1 run was repeated successfully:

- Add, edit, archive, restore and delete records; validation of contradicting prices
- Dashboard figures match hand-calculated values for week, month, quarter, year and custom ranges
- Search, filters, month navigation and screenshot gallery
- Screenshot upload, replacement and removal; size and type limits enforced by the server
- Other traders cannot open a record or read, sign, upload or delete its files
- No horizontal overflow at 360 px

## Phase 3 end-to-end run, 30 Dec 2026

Same local services. All passed, and the Phase 1 and 2 runs were repeated successfully:

- Create, edit, organise (year and month), filter and delete projects; date validation
- Add, view, edit and delete historical records with screenshots
- Win rate, average R, profit factor, expectancy and maximum drawdown match hand-calculated values
- Monthly, quarterly, annual, strategy and project comparisons
- Journal and backtest figures stay separate
- Another trader, and the admin's own workspace, cannot see the records
- No horizontal page overflow at 360 px (wide tables scroll inside their card)

## Phase 4 end-to-end run, 31 Dec 2026

Run after merging the redesigned navigation and record screens. Same local services. All passed, and the Phase 1, 2 and 3 runs were repeated successfully (78 browser checks in total):

- Shared and private news events, private notes, filters and calendar
- Analysis templates, instrument workspaces, screenshots, search, gallery and calendar history
- Sharing an analysis and its screenshot, revoking it, and the database enforcing the sharing permission
- No horizontal page overflow at 360 px

## Phases 5 to 7 run, 31 Dec 2026

Run on the latest interface. Same local services. 116 browser checks, 17 unit tests and the database permission tests passed:

- Library uploads, reading progress, private notes, shared books and resources
- Personal journal entries, reviews, calendar, attachments; hidden from other traders and from an administrator without journal access
- Reports for every period, CSV export, print to PDF, individual and combined admin reports, journal and backtest kept separate
- Goals and daily checklist, dashboard reminders
- Announcements, categories, activity log, system settings; traders blocked from all of them by the database
- No horizontal page overflow at 360 px on the new pages

Not covered by these runs: the backtest chart page and reading prices from screenshots.

## Prop firm rules and backtest screens, 31 Dec 2026

124 browser checks, 26 unit tests and the database permission tests passed. Covers templates, editing and validating rules, passing and failing challenges, daily and trailing limits, privacy of rule sets and the phone layout.

## Not yet verified

- A hosted Supabase project and a Vercel deployment
- Storage on a hosted project (tested only with a locally run Storage service)
- Real email delivery
- Physical phones and Safari

## Check after deploying

1. Sign in as admin and create two traders.
2. Sign in as each trader in separate browsers.
3. Request a password reset and follow the email.
4. Suspend one trader and confirm they are blocked after reloading.
