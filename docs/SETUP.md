# Setup and deployment

## 1. Create the Supabase project

1. Create a project at supabase.com.
2. In **Authentication** settings, turn **off** "Allow new users to sign up". Accounts are created by the administrator.
3. In **Authentication > URL Configuration**, set the Site URL to your app's address and add `https://YOUR-APP/reset-password` (and `http://localhost:5173/reset-password` for development) to the redirect URLs.
4. Set the minimum password length to 10.
5. For reliable password-reset email, configure your own SMTP provider. Supabase's built-in sender is heavily rate limited.

## 2. Database

With the Supabase CLI:

```bash
npx supabase init          # once; keeps the existing migrations and functions
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

Without the CLI, run the files in `supabase/migrations/` in name order in the SQL editor. Run each file once.

**Upgrading an existing project:** run only the files you have not run yet. Phase 4 added `20261230000004_research.sql`.

## 3. Server function

```bash
npx supabase functions deploy create-trader --no-verify-jwt
npx supabase secrets set ALLOWED_ORIGIN=https://YOUR-APP
```

`--no-verify-jwt` turns off the gateway's legacy token check. The function itself verifies the signed-in user and requires the administrator role. Set `ALLOWED_ORIGIN` without a trailing slash.

## 4. First administrator

1. In **Authentication > Users**, choose **Add user**, enter your email and a strong password, and confirm the email automatically.
2. In the SQL editor, run:

```sql
select public.promote_to_admin('you@example.com');
```

This function cannot be called from the app.

To let an administrator read traders' personal journals (off by default):

```sql
update public.profiles set can_view_journals = true where email = 'you@example.com';
```

Tell your traders if you enable this.

## 5. Trader accounts

Sign in as the administrator, open **Trader Management** and choose **Create trader**. Share the temporary password privately. The trader can change it under **Settings**.

Users added directly in the Supabase dashboard stay **pending** until activated in Trader Management.

## 6. Environment variables

| Name | Where | Value |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `.env`, Vercel | Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env`, Vercel | Publishable key (`sb_publishable_...`) |
| `ALLOWED_ORIGIN` | Function secret | Your app's address |

The function's secret key is supplied by Supabase. Never put a secret or `service_role` key in a `VITE_` variable.

## 7. Deploy to Vercel

1. Import the GitHub repository in Vercel. The framework preset is **Vite**.
2. Add the two `VITE_` variables.
3. Deploy, then put the deployed address into the Supabase URL settings and `ALLOWED_ORIGIN`.

## Updating an existing database

If migrations 1 to 3 are already applied, run `20261230000004_research.sql`, `20261231000005_platform.sql`, `20261231000006_propfirm.sql`, `20270101000007_admin_reads_prop_rules.sql`, `20270102000008_optional_entry_price.sql` `20270102000009_live_prop_accounts.sql` `20270102000010_admin_only_prop_changes.sql`, `20270102000011_trade_analysis.sql` and `20270102000012_courses.sql` in that order in the SQL editor. All are safe to run again.

## Journal access for an administrator

Personal journals are private. To let one administrator read them, run this in the SQL editor:

```sql
update public.profiles set can_view_journals = true where email = 'admin@example.com' and role = 'admin';
```
