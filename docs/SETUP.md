# Setting up Supabase and Vercel

What has to happen outside the repo before testers can sign in. Claude Code can't create accounts or projects. Work through it in order. Steps 1 to 6 are for the dev project. Step 7 is for production, later.

The site is a static build hosted on Vercel. The backend is Supabase: Postgres, sign-in and file storage. The database side is already written and tested: `supabase/migrations` holds the schema, row-level security, the review and invite functions, and storage rules. `npm run test` runs them against Postgres (PGlite) as every persona.

**Before anything else:** confirm Slalom allows Vercel and Supabase to hold colleagues' names, photos and work, and under which account. Vercel's free plan is for non-commercial use, so Slalom work needs a paid plan. Supabase's free plan pauses a project after about a week without activity.

## 1. Create the Supabase project

1. Create a project at supabase.com. Call it something like `slalomcx-dev`. Choose the region deliberately, because it can't change later.
2. Keep the database password somewhere safe. The app never uses it.
3. From Project Settings, API, copy the **Project URL** and the **publishable key** (called the anon key in older projects). Never copy the service role or secret key anywhere. The app doesn't use one (CLAUDE.md).

## 2. Sign-in settings

Under Authentication:

- Sign In / Providers: Email on. Confirm email on.
- Allow new users to sign up: **on**. The app sends invites as one-time sign-in links, which only work with sign-ups on. A database hook keeps it invitation only (next item).
- Hooks: add a **Before User Created** hook, type Postgres, function `public.hook_before_user_created`. Do this after step 3, when the function exists. Supabase then refuses to create an account for any address without an open invite. Without the hook, anyone could make an account. It still wouldn't grant anything, because rights only come from a claimed invite.
- Email Templates. **Confirm signup** goes to someone invited for the first time. **Magic Link** goes out when a curator uses Send again. Suggested wording for both:
  - Subject: `You're invited to Open Studio`
  - Body:
    ```html
    <p>A curator in Slalom's customer experience practice has invited you to make a panel on Open Studio.</p>
    <p><a href="{{ .ConfirmationURL }}">Sign in and choose a password</a></p>
    <p>The link works once, for an hour. If it has expired, ask the person who invited you to send it again.</p>
    ```
- Minimum password length 10, to match the app.
- URL Configuration: Site URL is the Vercel address once you have it (step 5). Add `<site>/welcome`, `https://*-<your-team>.vercel.app/welcome` for preview builds, and `http://localhost:4317/welcome` to Redirect URLs. Invite and password reset links land there, and the app asks for a password.
- Emails: set up custom SMTP. Supabase's built-in sender is limited to a handful of emails an hour and is meant for testing only. Use a sender on a Slalom-approved domain so invitations don't look like phishing.

## 3. Apply the migrations

Apply every file in `supabase/migrations`, oldest first, in the SQL editor. Or install the Supabase command-line tool and run `supabase link` then `supabase db push`, which Claude Code can do once you've logged in. Don't change the schema in the table editor. Every change has to exist as a file in the repo.

`20261210000600_media_uploads.sql` sets the media bucket's size limit and allowed file types. If that update is refused, set them in Storage settings instead: 500 MB, and the types listed in that file.

If a migration fails, send Claude Code the exact error. They were tested on Postgres with stand-ins for Supabase's `auth` and `storage` schemas. Three things are worth checking:

- The foreign keys to `auth.users`.
- The insert into `storage.buckets`.
- Grants for the `anon` and `authenticated` roles.

## 4. Seed the dev project, and make yourself admin

Dev project only. Never production.

1. Run `supabase/seed/seed.sql` in the SQL editor. It adds the 25 fictional people, their panels, works and media records, all marked `is_test`, and an unclaimed invite per person at `<id>@personas.slalomcx.test`.
2. Add your own address. It stays out of the repo:
   ```sql
   insert into public.admin_bootstrap (email) values ('your.address@example.com');
   ```
3. Give yourself a person record and an invite, so you have a panel. The app only treats you as an admin once you're linked to a person. Fill in your own details here, in the SQL editor, never in a file in the repo:
   ```sql
   insert into public.people (id, slug, status, display_name, role, office, start_year, capabilities)
   values ('p-owner', 'your-name', 'current', 'Your Name', 'Your title', 'Your office', 2015, '{cx-strategy}');
   insert into public.invites (email, person_id) values ('your.address@example.com', 'p-owner');
   ```
4. In Authentication, Users, invite yourself. Open the link and choose a password. The app links you to your person and makes you admin through `bootstrap_admin()`. Delete the `admin_bootstrap` row afterwards.

From here on, invite everyone else from the app (step 8).

## 5. Create the Vercel project

1. In Vercel, add a new project from the GitHub repo `tomdahl21/slalomcx`. Vercel reads `vercel.json`: Vite, `npm run build`, output `dist`.
2. Environment variables, for Production and Preview:
   - `VITE_SUPABASE_URL`: the Project URL from step 1.
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: the publishable key from step 1.
   - Don't set `VITE_ENABLE_PERSONAS`. Personas only exist in local dev builds anyway.
3. Deploy. Every push to `main` deploys, and every other branch gets its own preview address.
4. Put the Vercel address into Supabase's Site URL and Redirect URLs (step 2).

## 6. Persona accounts for testing

In Authentication, Users, use "Add user" with "Auto confirm" for each persona you want to test as: `p02@personas.slalomcx.test` (Jo Park, member), `p19@…` (Gus Abernathy) and `p11@…` (Priya Venkataraman). On first sign-in each claims its invite. Once Gus has signed in once, make him a curator in the SQL editor. The editor runs as the project owner, so it can write the roles table directly. The app never can:

```sql
insert into public.user_roles (user_id, role)
select user_id, 'curator' from public.people where id = 'p19' and user_id is not null;
```

Then send Claude Code the Vercel address. It runs a smoke test as each persona: an invite link, choosing a password, signing in, an upload, a visitor not seeing the image until a curator publishes, and publishing.

## 7. Before real invitations go out (production)

- A separate production Supabase project with no seed and no persona accounts, and the production Vercel environment pointing at it. Remove every `is_test` row before launch.
- Custom SMTP on a Slalom domain, with its sending limit raised before launch week.
- Keep the media bucket private. Media is served through signed links that expire after an hour.
- `slalomcx.com` as a custom domain in Vercel, once someone with DNS access is available.
- The repo moved into the Slalom GitHub organisation, which needs an org admin.

## 8. Inviting people

Signed in as a curator or admin, use **Invite people** at the bottom of the Floor, or go to `/invite`. On a phone, type the address: the bar at the bottom is hidden on small screens.

1. Enter their name, email, job title, office, start year and what they do. Send invite creates their person record and invite, then emails them a sign-in link.
2. They open the link, choose a password, and land on their own blank panel. Nobody else sees it until a curator publishes their first version.
3. The list shows who has joined. For anyone who hasn't, Send again emails a new link, and Cancel takes the invite back. If nobody has signed in as that person, Cancel removes the person record too.

Supabase's built-in sender only sends a few emails an hour. Set up custom SMTP (step 2) before you invite more than a few people. If an email doesn't send, the invite is still saved and the page says why. Use Send again once the limit resets.

To make someone a curator once they've signed in, run this in the SQL editor with their address:

```sql
insert into public.user_roles (user_id, role)
select claimed_by, 'curator' from public.invites where email = 'their.address@example.com' and claimed_by is not null;
```
