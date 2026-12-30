# Testing (Phase 1)

## Automated

```bash
npm run build      # type check and production build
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

## Not yet verified

- A hosted Supabase project and a Vercel deployment
- Real Supabase Storage: the file policies were tested only against a stand-in table, and there is no upload screen yet
- Real email delivery
- Physical phones and Safari

## Check after deploying

1. Sign in as admin and create two traders.
2. Sign in as each trader in separate browsers.
3. Request a password reset and follow the email.
4. Suspend one trader and confirm they are blocked after reloading.
