-- Run after study.sql. Reading runs (history), a day-by-day plan, progress and bookmarks.
create table if not exists public.pf_study_runs (
  id uuid primary key default gen_random_uuid(),
  group_name text not null,
  name text not null,
  started_on date not null default current_date,
  days int not null check (days between 1 and 365),
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists pf_study_one_active_run on public.pf_study_runs (group_name) where status = 'active';

create table if not exists public.pf_study_run_items (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.pf_study_runs (id) on delete cascade,
  topic text not null,
  subtopic text not null,
  day int not null check (day >= 1),
  status text not null default 'todo' check (status in ('todo', 'read', 'skipped')),
  read_at timestamptz,
  unique (run_id, topic, subtopic)
);

create table if not exists public.pf_study_bookmarks (
  id bigint generated always as identity primary key,
  group_name text not null,
  topic text not null,
  subtopic text not null,
  created_at timestamptz not null default now(),
  unique (group_name, topic, subtopic)
);

do $$
declare t text;
begin
  foreach t in array array['pf_study_runs', 'pf_study_run_items', 'pf_study_bookmarks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "study admin" on public.%I', t);
    execute format('create policy "study admin" on public.%I for all to authenticated using (public.pf_is_admin()) with check (public.pf_is_admin())', t);
  end loop;
end $$;

-- Starts a fresh run. The previous active run is archived, never changed or deleted.
create or replace function public.pf_study_start_run(p_group text, p_name text, p_days int, p_start date)
returns uuid language plpgsql security invoker set search_path = public as $$
declare rid uuid;
begin
  if not exists (select 1 from pf_study where group_name = p_group) then
    raise exception 'This group has no notes yet';
  end if;
  update pf_study_runs set status = 'archived', ended_at = now() where group_name = p_group and status = 'active';
  insert into pf_study_runs (group_name, name, started_on, days)
  values (p_group, btrim(p_name), coalesce(p_start, current_date), p_days) returning id into rid;
  insert into pf_study_run_items (run_id, topic, subtopic, day)
  select rid, s.topic, s.subtopic, (((s.rn - 1) * p_days) / s.n + 1)::int
    from (select topic, subtopic,
                 row_number() over (order by min(pos), topic, subtopic) as rn,
                 count(*) over () as n
            from pf_study where group_name = p_group group by topic, subtopic) s;
  return rid;
end $$;

-- Adds subtopics that were created after the run started (on its last day).
create or replace function public.pf_study_sync_run(p_run uuid)
returns int language plpgsql security invoker set search_path = public as $$
declare r public.pf_study_runs%rowtype; added int;
begin
  select * into r from pf_study_runs where id = p_run;
  if not found then raise exception 'Run not found'; end if;
  insert into pf_study_run_items (run_id, topic, subtopic, day)
  select p_run, s.topic, s.subtopic, r.days
    from (select distinct topic, subtopic from pf_study where group_name = r.group_name) s
  on conflict (run_id, topic, subtopic) do nothing;
  get diagnostics added = row_count;
  return added;
end $$;

revoke all on function public.pf_study_start_run(text, text, int, date), public.pf_study_sync_run(uuid) from public, anon;
grant execute on function public.pf_study_start_run(text, text, int, date), public.pf_study_sync_run(uuid) to authenticated;

select count(*) as runs from public.pf_study_runs;
