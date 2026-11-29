# Portfolio with an admin panel

Everything on the site (photo, text, experience, projects, skills, achievements, resume files)
lives in Supabase and is edited at **`/admin`**. No code changes needed to update content.

## One-time setup (about 10 minutes)

1. **Admin login.** Use an existing user from Authentication → Users, or *Add user* → *Create new user*
   (tick *Auto Confirm User*). Sign-ups can stay on: this app only lets the one email in `schema.sql` into `/admin`.
2. **Create the tables.** SQL Editor → New query → paste all of `supabase/schema.sql` → Run.
   Change the admin email near the bottom first if it is not `raheelkhan.work@gmail.com`.
   Everything it creates starts with `pf_` or `portfolio-`, so it will not touch your other projects.
   It also loads your current content and is safe to run again.
3. **Check:** Table Editor should now show `pf_admins` with exactly one row (you).
4. **Add your keys.** Copy `.env.example` to `.env` and paste your *publishable* key
   (Project Settings → API Keys → `sb_publishable_...`). Use only the publishable/anon key here.
5. Run it: `npm install` then `npm run dev`. Open `/admin`, sign in.
6. In the admin:
   - **Profile** → upload your photo (it is shrunk automatically).
   - **Files** → upload the Software Engineer resume as **Public**, and tick *Use this for the Resume button*.
     Upload the AI Engineer resume as **Private**. Only you can download it.

## Deploying

Set the same two `VITE_` variables in your host (Vercel/Netlify). `vercel.json` and `public/_redirects`
already make `/admin` work on refresh. After deploying, edits in the admin show up on the live site immediately.

## How it is protected

- Visitors can only call one read function (`pf_get_portfolio`). Hidden items and private files are never returned.
- Only the single user in the `pf_admins` table can change data or files (row-level security). Other
  users of your shared Supabase project can sign in but see and change nothing here.
- The browser only ever holds the publishable key. The `service_role` / secret key is never used by this app.

## Notes

- Resumes must be uploaded as PDFs. Open your resume HTML, pick the version, Print → Save as PDF.
- The contact section uses a mail link (no form), so there is no inbox or spam to manage.
- Forgot password: reset the user in Supabase → Authentication → Users.
