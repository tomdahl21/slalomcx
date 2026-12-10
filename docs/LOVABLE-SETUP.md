# Connecting Lovable Cloud

What has to happen in Lovable before the app can use the real backend. Claude Code can't do these steps from the repo. Work through them in order. Steps 1 to 6 are for the dev project. Step 7 is for production, later.

The database side is already written and tested: `supabase/migrations` holds the schema, row-level security, the review and invite functions, and storage rules. `npm run test` runs them against a real Postgres (PGlite) as every persona.

## 1. Create the project and connect Git

1. Create a Lovable project with a minimal prompt so the Cloud backend exists. Choose the region deliberately, because it can't change later.
2. Turn on GitHub sync. This repo has no commits or remote yet, so either push it to a new GitHub repo and connect Lovable to that, or let Lovable create the repo and copy this code in. Tell Claude Code which you chose.
3. Don't prompt Lovable to change code. Claude Code writes all application code (CLAUDE.md).
4. Send Claude Code the paths of the files Lovable generated, usually `src/integrations/supabase/client.ts` and `types.ts`. They get listed in CLAUDE.md as files we never edit.

## 2. Sign-in settings

Under Cloud, Users or Auth settings:

- Email and password sign-in on.
- Confirm email on. Auto-confirm off.
- Disable sign-up on, which is option A in ARCHITECTURE.md. People only get accounts by invitation.

## 3. Apply the migrations

Apply every file in `supabase/migrations`, oldest first, through Lovable's migration mechanism or the SQL editor. Don't make schema changes in Lovable's table editor. Every change has to exist as a file in the repo.

If a migration fails, send Claude Code the exact error. These were tested on Postgres with stand-ins for Supabase's `auth` and `storage` schemas, not on Lovable Cloud itself. Three things are worth checking:

- The foreign keys to `auth.users`.
- The insert into `storage.buckets`.
- Grants for the `anon` and `authenticated` roles.

## 4. Seed the dev project

Dev project only. Never production.

Run `supabase/seed/seed.sql` in the SQL editor. It adds the 25 fictional people, their panels, works and media records, all marked `is_test`. It also adds an unclaimed invite per person at `<id>@personas.slalomcx.test`, for example `p02@personas.slalomcx.test` for Jo Park.

## 5. Make yourself admin

1. In the SQL editor, add your own address. It stays out of the repo:
   ```sql
   insert into public.admin_bootstrap (email) values ('your.address@example.com');
   ```
2. Create a user for that address and sign in once. Once sign-in is wired up, the app calls `bootstrap_admin()`, which makes the first listed address admin. It does nothing if an admin already exists.
3. Delete the row afterwards.

You also need a person record and an invite for yourself, so that you have a panel. Claude Code can add a migration for that once you say which fictional or real record to use. Real colleagues never go in the repo, so a real record would be entered in Lovable, not in a file.

## 6. Persona accounts for testing

In the Cloud users view, use "Create new user" for each persona you want to test as: `p02@personas.slalomcx.test` (Jo Park, member), `p19@…` (Gus Abernathy) and `p11@…` (Priya Venkataraman). Users created this way are confirmed automatically. On first sign-in each one claims its invite.

Then, as admin, make Gus a curator and Priya an admin:

```sql
select public.grant_role('p19', 'curator');
select public.grant_role('p11', 'admin');
```

`grant_role` checks that the caller is an admin, so run it from the app as yourself, or ask Claude Code for a one-off script.

## 7. Before real invitations go out (production)

- A separate production project with no seed and no persona accounts. Remove every `is_test` row before launch.
- An email sender on our own domain, so invitations don't look like phishing.
- Raise the emails-per-hour limit before launch week.
- Keep public buckets blocked. Media is served through signed links that expire after an hour.
- Set the project upload limit to about 600 MB. The app enforces smaller limits per type.
- `slalomcx.com` as a custom domain, once someone with DNS access is available.

## What Claude Code does once 1 and 2 are done

- Wire `createSupabaseRepository` in `src/lib/repo/supabase.ts` to the generated client, chosen when `VITE_SUPABASE_URL` is set. The JSON repository stays for tests and the dev persona switcher.
- Sign-in screens: email and password, confirmation, password reset. On first sign-in, call `claim_invite()` and `bootstrap_admin()`, then build the viewer with `viewerFromSession` (`src/lib/auth/session.ts`).
- Uploads to the `media` bucket at `{personId}/{mediaId}/{file}` with progress shown in place, replacing the data URLs the demo stores in the browser.
- A short smoke test against the dev project as each persona, to confirm the PGlite results hold on Lovable Cloud.
