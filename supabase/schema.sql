-- =====================================================================
-- Portfolio CMS schema
-- Run this whole file once in: Supabase Dashboard > SQL Editor > New query
-- It is safe to run again: tables use IF NOT EXISTS and seed content is
-- only inserted into tables that are still empty.
--
-- Safe for a SHARED Supabase project: every table, function and storage
-- bucket this file creates is prefixed "pf_" / "portfolio-", so it cannot
-- touch tables from your other projects. Other projects' users may exist in
-- auth.users; only the single email below is ever allowed into /admin.
--
-- BEFORE running it:
--   1. Make sure your admin email exists under Authentication > Users
--      (reuse your existing user, or "Add user" with Auto Confirm ticked).
--   2. Change ADMIN_EMAIL near the bottom of this file if it is not yours.
-- =====================================================================

-- ---------- helpers ---------------------------------------------------

create table if not exists public.pf_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.pf_admins enable row level security;
-- No policies on purpose: the API can never read or write this table.
-- At most ONE row can ever exist here (you).
create unique index if not exists pf_admins_single on public.pf_admins ((true));

create or replace function public.pf_is_admin()
returns boolean
language sql stable security definer
set search_path = public, auth
as $$
  select exists (select 1 from public.pf_admins where user_id = auth.uid());
$$;
revoke all on function public.pf_is_admin() from public;
grant execute on function public.pf_is_admin() to anon, authenticated;

create or replace function public.pf_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- tables ----------------------------------------------------

create table if not exists public.pf_profile (
  id                int primary key default 1 check (id = 1),
  full_name         text not null default '',
  role_title        text not null default '',
  hero_headline     text not null default '',
  hero_intro        text not null default '',
  availability_text text not null default '',
  show_availability boolean not null default true,
  location          text not null default '',
  email             text not null default '',
  phone             text not null default '',
  show_phone        boolean not null default true,
  about_body        text not null default '',
  focus_areas       jsonb not null default '[]'::jsonb,
  highlights        jsonb not null default '[]'::jsonb,
  links             jsonb not null default '[]'::jsonb,
  photo_path        text,
  photo_alt         text not null default '',
  contact_heading   text not null default '',
  contact_body      text not null default '',
  seo_title         text not null default '',
  seo_description   text not null default '',
  updated_at        timestamptz not null default now()
);

create table if not exists public.pf_documents (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  kind       text not null default 'resume' check (kind in ('resume', 'certificate', 'other')),
  bucket     text not null check (bucket in ('portfolio-public', 'portfolio-private')),
  file_path  text not null,
  file_name  text not null default '',
  mime_type  text not null default '',
  size_bytes bigint not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- only a publicly downloadable file can be the site's Resume button
  constraint primary_must_be_public check (not is_primary or bucket = 'portfolio-public')
);
create unique index if not exists pf_documents_one_primary
  on public.pf_documents (is_primary) where is_primary;

create table if not exists public.pf_experience (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null default 'work' check (kind in ('work', 'education')),
  organization text not null,
  title        text not null,
  location     text not null default '',
  start_label  text not null default '',
  end_label    text not null default '',
  summary      text not null default '',
  bullets      text[] not null default '{}',
  tags         text[] not null default '{}',
  sort_order   int not null default 0,
  visible      boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.pf_projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  category    text not null default '',
  status      text not null default '',
  summary     text not null default '',
  highlights  text[] not null default '{}',
  stack       text[] not null default '{}',
  github_url  text not null default '',
  demo_url    text not null default '',
  image_path  text,
  sort_order  int not null default 0,
  visible     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.pf_skill_groups (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  items      text[] not null default '{}',
  sort_order int not null default 0,
  visible    boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pf_achievements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  issuer      text not null default '',
  date_label  text not null default '',
  description text not null default '',
  link_url    text not null default '',
  document_id uuid references public.pf_documents (id) on delete set null,
  sort_order  int not null default 0,
  visible     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['pf_profile','pf_documents','pf_experience','pf_projects','pf_skill_groups','pf_achievements']
  loop
    execute format('drop trigger if exists pf_touch_%1$s on public.%1$I', t);
    execute format('create trigger pf_touch_%1$s before update on public.%1$I for each row execute function public.pf_touch_updated_at()', t);
  end loop;
end $$;

-- ---------- row level security ---------------------------------------
-- Visitors never read these tables directly. They call pf_get_portfolio()
-- below, which returns only visible items and public files.
-- Only the admin account can read or write the tables themselves.

do $$
declare t text;
begin
  foreach t in array array['pf_profile','pf_documents','pf_experience','pf_projects','pf_skill_groups','pf_achievements']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "admin full access" on public.%I', t);
    execute format('create policy "admin full access" on public.%I for all to authenticated using (public.pf_is_admin()) with check (public.pf_is_admin())', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- ---------- public read function (one round trip for the whole site) --

create or replace function public.pf_get_portfolio()
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'profile',
      (select to_jsonb(p) from public.pf_profile p where p.id = 1),
    'experience',
      coalesce((select jsonb_agg(to_jsonb(e) order by e.sort_order, e.created_at)
                from public.pf_experience e where e.visible), '[]'::jsonb),
    'projects',
      coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order, x.created_at)
                from public.pf_projects x where x.visible), '[]'::jsonb),
    'skill_groups',
      coalesce((select jsonb_agg(to_jsonb(s) order by s.sort_order, s.created_at)
                from public.pf_skill_groups s where s.visible), '[]'::jsonb),
    'achievements',
      coalesce((select jsonb_agg(
                  to_jsonb(a) || jsonb_build_object('document',
                    (select jsonb_build_object('bucket', d.bucket, 'file_path', d.file_path, 'file_name', d.file_name)
                     from public.pf_documents d
                     where d.id = a.document_id and d.bucket = 'portfolio-public'))
                  order by a.sort_order, a.created_at)
                from public.pf_achievements a where a.visible), '[]'::jsonb),
    'resume',
      (select jsonb_build_object('label', d.label, 'bucket', d.bucket, 'file_path', d.file_path, 'file_name', d.file_name)
       from public.pf_documents d
       where d.is_primary and d.bucket = 'portfolio-public'
       limit 1)
  );
$$;
revoke all on function public.pf_get_portfolio() from public;
grant execute on function public.pf_get_portfolio() to anon, authenticated;

-- ---------- admin helper functions -----------------------------------

-- Re-numbers a list in one call. Runs with the caller's rights, so RLS
-- still applies and only the admin can use it.
create or replace function public.pf_reorder_items(p_table text, p_ids uuid[])
returns void
language plpgsql security invoker
set search_path = public
as $$
begin
  if p_table not in ('pf_experience', 'pf_projects', 'pf_skill_groups', 'pf_achievements') then
    raise exception 'Unknown list: %', p_table;
  end if;
  execute format(
    'update public.%I t set sort_order = o.ord * 10 from unnest($1) with ordinality as o(id, ord) where t.id = o.id',
    p_table
  ) using p_ids;
end;
$$;
revoke all on function public.pf_reorder_items(text, uuid[]) from public;
grant execute on function public.pf_reorder_items(text, uuid[]) to authenticated;

-- Makes one public file the site's Resume button (and un-marks the old one).
create or replace function public.pf_set_primary_document(p_id uuid)
returns void
language plpgsql security invoker
set search_path = public
as $$
begin
  if not exists (select 1 from public.pf_documents where id = p_id and bucket = 'portfolio-public') then
    raise exception 'Only a public file can be the site resume';
  end if;
  update public.pf_documents set is_primary = false where is_primary and id <> p_id;
  update public.pf_documents set is_primary = true where id = p_id;
end;
$$;
revoke all on function public.pf_set_primary_document(uuid) from public;
grant execute on function public.pf_set_primary_document(uuid) to authenticated;

-- ---------- storage ---------------------------------------------------
-- portfolio-public  : public.  Photo, project images, and public downloads
--                (the resume visitors can download).
-- portfolio-private : private. Files only you can open, e.g. the AI Engineer
--                resume. Reached through short-lived signed links.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('portfolio-public', 'portfolio-public', true, 20971520,
   array['image/jpeg','image/png','image/webp','image/avif','image/gif','application/pdf',
         'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('portfolio-private', 'portfolio-private', false, 20971520,
   array['image/jpeg','image/png','image/webp','application/pdf','text/plain',
         'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "portfolio admin manages files" on storage.objects;
create policy "portfolio admin manages files" on storage.objects
  for all to authenticated
  using (bucket_id in ('portfolio-public', 'portfolio-private') and public.pf_is_admin())
  with check (bucket_id in ('portfolio-public', 'portfolio-private') and public.pf_is_admin());

-- ---------- make your account the admin ------------------------------

insert into public.pf_admins (user_id)
select id from auth.users
where lower(email) = lower('raheelkhan.work@gmail.com')  -- ADMIN_EMAIL
on conflict do nothing;

do $$
begin
  if not exists (select 1 from public.pf_admins) then
    raise warning 'No admin was created: no user with that email exists yet. Create the user, then run this file again.';
  end if;
end $$;

-- ---------- starting content -----------------------------------------
-- Everything below is editable from /admin afterwards.

insert into public.pf_profile (
  id, full_name, role_title, hero_headline, hero_intro, availability_text, show_availability,
  location, email, phone, show_phone, about_body, focus_areas, highlights, links,
  photo_alt, contact_heading, contact_body, seo_title, seo_description
) values (
  1,
  'Raheelkhan Lohani',
  'Software Engineer',
  'I build the payment, order and workflow systems that B2B marketplaces run on.',
  'Full-stack software engineer at Brand Brigade Marketing, working across React, Node.js and PostgreSQL. I work on features from the database schema to the screen: checkout and payments, seller wallets, sales workflows, and the performance of the app people actually use.',
  'Open to full-time and remote roles',
  true,
  'Rajkot, India',
  'raheelkhan.work@gmail.com',
  '+91 94285 45871',
  true,
  E'I''m a software engineer at Brand Brigade Marketing in Rajkot. There I built the internal CRM and BBM Marketplace, a multi-seller B2B commerce platform for industrial and commercial products. The work covers JioPay checkout, per-seller orders and wallets, negotiated buyer pricing, real-time chat and enquiry workflows, and a separate admin application.\n\nBefore that I finished a B.Tech in Computer Engineering at Marwadi University (9.58 CGPA) and worked on a Next.js CMS platform and on machine-learning projects. I care about getting the unglamorous parts right (money, stock, permissions) and about pages that load quickly.',
  '[
    {"title":"Payments and orders","text":"Hosted checkout, signed requests, server-verified amounts and transactional stock handling."},
    {"title":"Product workflows","text":"Multi-seller carts, wallets, RFQs, enquiry chat and CRM pipelines."},
    {"title":"Data and backend","text":"PostgreSQL functions, row locking, role-based access and cron-driven reports."},
    {"title":"Front-end performance","text":"Code splitting, lazy loading and image work that took a homepage from 40.9 MB to 938 KB."}
  ]'::jsonb,
  '[
    {"value":"40.9 MB → 938 KB","label":"Homepage transfer after code splitting and image work"},
    {"value":"5–7 s → under 1 s","label":"CRM Excel bill import"},
    {"value":"60+","label":"Pages in a CMS-driven Next.js site"},
    {"value":"9.58","label":"B.Tech CGPA, Marwadi University"}
  ]'::jsonb,
  '[
    {"label":"GitHub","url":"https://github.com/Raheelkhan-05"},
    {"label":"LinkedIn","url":"https://www.linkedin.com/in/raheelkhan-lohani"}
  ]'::jsonb,
  'Portrait of Raheelkhan Lohani',
  'Have a role or a project in mind?',
  'Email is the quickest way to reach me.',
  'Raheelkhan Lohani — Software Engineer',
  'Software engineer building full-stack product systems with React, Node.js and PostgreSQL: payments, checkout and real-time workflows.'
) on conflict (id) do nothing;

insert into public.pf_experience (kind, organization, title, location, start_label, end_label, summary, bullets, tags, sort_order)
select * from (values
  ('work', 'Brand Brigade Marketing Pvt Ltd', 'Software Engineer', 'Rajkot, India', 'Jun 2026', 'Present',
   'Built BBM Marketplace, a multi-seller B2B platform for industrial and commercial products, and the internal CRM used by sales, accounts and management.',
   array[
     'Integrated JioPay hosted checkout for UPI and net banking with signed requests, hash-verified responses and backend status checks. Orders are marked paid only after the gateway confirms the exact amount.',
     'Built order and inventory workflows that validate price, MOQ, stock and commission on the server, using database transactions and row locking so order and stock changes stay consistent.',
     'Implemented multi-seller checkout and seller finances: per-seller orders, prepaid wallets, commission, refunds, credit limits and held payouts for disputes.',
     'Added negotiated buyer pricing and GSTIN-based access across product feeds, cart, checkout and order placement.',
     'Developed real-time buyer–seller chat and notifications, plus RFQs, quotations and sales enquiry workflows with WhatsApp reminders.',
     'Reduced homepage transfer from 40.9 MB to 938 KB and requests from 224 to 135 through code splitting, lazy loading and image compression.',
     'Cut the CRM Excel bill import from 5–7 seconds to under 1 second, and automated daily PDF reports and task digests with Vercel Cron.'
   ],
   array['React','Node.js','Express','Supabase PostgreSQL','JioPay'], 10),
  ('work', 'Career Lab Consulting Pvt Ltd', 'Full-Stack Developer (Agentic AI Intern)', 'Remote', 'Feb 2026', 'Jun 2026',
   'Built a CMS-driven Next.js website and its admin panel.',
   array[
     'Built a CMS-driven Next.js website with 60+ pages, an admin panel and live preview so editors can update content without a deployment.',
     'Implemented OTP login, JWT in httpOnly cookies, TOTP two-factor authentication and middleware-enforced role permissions.',
     'Fixed a production cross-domain session issue by moving session validation to a backend /auth/me endpoint.',
     'Added Socket.io notifications for payments, bookings and enquiries, with unread counters and filters.'
   ],
   array['Next.js','Prisma','MySQL (TiDB)','Socket.io'], 20),
  ('work', 'BrainyBeam Info-Tech Pvt. Ltd.', 'Data Science & Machine Learning Intern', 'Ahmedabad', 'May 2025', 'Jun 2025',
   'Built machine-learning pipelines with XGBoost, MLflow and SHAP, including feature engineering and model interpretability.',
   array[]::text[], array['Python','XGBoost','MLflow','SHAP'], 30),
  ('work', 'BrainyBeam Technologies', 'MERN Stack Intern', 'Ahmedabad', 'May 2024', 'Jun 2024',
   'Built full-stack web applications with MongoDB, Express, React and Node.js: responsive interfaces, REST APIs and authentication.',
   array[]::text[], array['MongoDB','Express','React','Node.js'], 40),
  ('education', 'Marwadi University', 'B.Tech, Computer Engineering', 'Rajkot', 'Aug 2022', 'Feb 2026',
   'CGPA 9.58, including a perfect 10.0 SGPA in Semester 5.',
   array[]::text[], array[]::text[], 50)
) as v(kind, organization, title, location, start_label, end_label, summary, bullets, tags, sort_order)
where not exists (select 1 from public.pf_experience);

insert into public.pf_projects (name, category, status, summary, highlights, stack, github_url, demo_url, sort_order)
select * from (values
  ('BBM Marketplace', 'Work project', 'Employer product, source private',
   'A multi-seller B2B marketplace for industrial and commercial products, with checkout, seller wallets and a separate admin application.',
   array[
     'JioPay hosted checkout with hash-verified responses and payment recovery for interrupted transactions.',
     'Five-level catalogue hierarchy, GST-verified seller onboarding and bulk Excel uploads.',
     'Real-time chat, RFQs and notifications, plus PWA and Capacitor Android support.'
   ],
   array['React','Vite','Node.js','Express','Supabase PostgreSQL','JioPay','Capacitor'], '', '', 10),
  ('Internal CRM', 'Work project', 'Employer product, source private',
   'Internal tool that takes a lead through enquiry, sample, quotation and order for sales, accounts and management.',
   array[
     'Role-based access, search and shared human-readable record IDs across the pipeline.',
     'Daily PDF reports and task-digest emails scheduled with Vercel Cron.',
     'Bill Dues module with credit-day and post-dated-cheque tracking; Excel import cut from 5–7 seconds to under 1 second.'
   ],
   array['React','Node.js','PostgreSQL','Vercel Cron'], '', '', 20),
  ('Mentivio', 'Personal project', 'Live demo',
   'A full-stack learning app with a React interface, Node.js services and a Flask service that answers questions over custom knowledge bases.',
   array[
     'Retrieval-based tutor for contextual question answering, with generated quizzes and flashcards.',
     'Flask services containerized with Docker.'
   ],
   array['React','Node.js','Flask','MongoDB','Docker'],
   'https://github.com/Raheelkhan-05/Mentivio', 'https://mentivio.vercel.app', 30),
  ('TED Talk Recommender', 'Personal project', 'Live demo',
   'Recommends TED Talks by meaning rather than keywords, using DistilBERT embeddings and cosine similarity.',
   array[
     '25% more relevant than a TF-IDF baseline, with responses under 300 ms.',
     'User preferences stored in Firebase Firestore to personalize recommendations across sessions.'
   ],
   array['DistilBERT','Flask','React','Firebase'],
   'https://github.com/Raheelkhan-05/TedTalks', 'https://tedtalks-ml.vercel.app', 40),
  ('Hybrid Resume Screener', 'Personal project', 'Live demo',
   'Parses resumes into structured JSON and scores candidates with a mix of semantic similarity, keywords and experience.',
   array[
     'Reported 30% better parsing accuracy than keyword-only matching.',
     'Batch processing and a candidate ranking dashboard with a breakdown of each score.'
   ],
   array['React','Node.js','Express','MongoDB','Azure','Python'],
   'https://github.com/Raheelkhan-05/ResumeScreener', 'https://resumescreener-hybrid.vercel.app', 50)
) as v(name, category, status, summary, highlights, stack, github_url, demo_url, sort_order)
where not exists (select 1 from public.pf_projects);

insert into public.pf_skill_groups (title, items, sort_order)
select * from (values
  ('Languages',               array['JavaScript','TypeScript','Python','SQL (PostgreSQL, PL/pgSQL)','C++'], 10),
  ('Frontend',                array['React','Vite','Next.js','Tailwind CSS','React Router','Responsive UI'], 20),
  ('Backend',                 array['Node.js','Express','REST APIs','JWT authentication','Role-based access','Prisma','Flask','FastAPI','Cron jobs'], 30),
  ('Databases',               array['PostgreSQL','Supabase','SQL functions','Transactions and row locking','Row-level security','MySQL','MongoDB','Firebase'], 40),
  ('Payments and commerce',   array['JioPay','Hosted checkout','Payment verification','HMAC and hash validation','Webhooks','Wallets and refunds'], 50),
  ('Real-time and integrations', array['Supabase Realtime','Socket.io','WhatsApp Cloud API','Email integrations','Capacitor'], 60),
  ('Tooling',                 array['Git and GitHub','Docker','Vercel','Render','Postman','Performance profiling'], 70)
) as v(title, items, sort_order)
where not exists (select 1 from public.pf_skill_groups);

insert into public.pf_achievements (title, issuer, date_label, description, sort_order)
select * from (values
  ('Perfect 10.0 SGPA in Semester 5', 'Marwadi University', '', 'B.Tech Computer Engineering.', 10),
  ('B.Tech Computer Engineering, 9.58 CGPA', 'Marwadi University', 'Feb 2026', 'Graduated with a CGPA of 9.58.', 20),
  ('LeetCode 2024 Annual Badge', 'LeetCode', '2024', 'Solved problems for 300+ consecutive days.', 30),
  ('Explore Machine Learning using Python', 'Infosys Springboard', 'Mar 2025', 'Certification.', 40),
  ('Database Programming with SQL', 'Oracle Academy', 'Oct 2023', 'Certification.', 50),
  ('Campus Creative Officer, Coding Ninjas 10X Club', 'Coding Ninjas', 'From Jan 2025', 'Led 10+ volunteers and raised event attendance by 20%.', 60)
) as v(title, issuer, date_label, description, sort_order)
where not exists (select 1 from public.pf_achievements);
