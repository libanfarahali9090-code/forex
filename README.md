# FOREX COMMAND

Multi-trader forex research, record-keeping and learning platform. All trading records are manual, educational or demo entries. There are no brokerage connections, order routing or money movement.

Stack: React, Vite, TypeScript, Tailwind CSS, Supabase (PostgreSQL, Auth, Storage, Edge Functions), Vercel.

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Foundation, authentication, roles, database, security rules, design system, trader management | Done |
| 2 | Trader dashboard and trading journal | Done |
| 3 | Backtesting laboratory | Done |
| 4 | News and market analysis | Done |
| 5 | Trading library and personal journal | Not started |
| 6 | Admin management and reporting | Not started |
| 7 | Testing, security audit and deployment | Not started |

The database tables, row level security and private storage buckets for later phases already exist.

## Run

```bash
npm install
cp .env.example .env   # fill in your Supabase values
npm run dev
```

- [Setup and deployment](docs/SETUP.md)
- [Testing](docs/TESTING.md)

## Layout

```
src/app          routes and guards
src/components   design system and navigation
src/features     auth, dashboard, journal, backtest, news, analysis, account, trader management
src/lib          Supabase client and shared types
supabase/        migrations, create-trader function, security tests
```

## Access model

| Data | Owner | Admin | Other traders |
| --- | --- | --- | --- |
| Trades, accounts, backtests, goals, screenshots | Full | Read | None |
| Personal journal and its files | Full | Read only if explicitly authorised | None |
| Reading notes, progress, news notes | Full | None | None |
| Market analysis | Full | Shared only | Shared only |
| News and books | Full | Manages shared items | Shared items only |

Suspended and pending accounts can read only their own profile.
