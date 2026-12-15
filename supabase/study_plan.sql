-- Run after study.sql. Safe to run again, and it upgrades the earlier version of this file.
-- A "round" is one pass through a course. Each round has its own day-by-day plan and progress.
create table if not exists public.pf_study_runs (
  id uuid primary key default gen_random_uuid(),
  group_name text not null,
  name text not null,
  started_on date not null default current_date,
  days int,
  status text not null default 'draft',
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.pf_study_runs alter column days drop not null;
alter table public.pf_study_runs drop constraint if exists pf_study_runs_days_check;
alter table public.pf_study_runs drop constraint if exists pf_study_runs_status_check;
alter table public.pf_study_runs add constraint pf_study_runs_status_check
  check (status in ('draft', 'active', 'completed', 'archived'));
drop index if exists public.pf_study_one_active_run;
create unique index if not exists pf_study_one_current_round on public.pf_study_runs (group_name) where status in ('draft', 'active');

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

drop function if exists public.pf_study_start_run(text, text, int, date);
drop function if exists public.pf_study_sync_run(uuid);

-- Start again from the beginning: the current round is archived untouched, and a new round
-- starts with the same day plan and zero progress.
create or replace function public.pf_study_restart(p_group text, p_name text, p_start date)
returns uuid language plpgsql security invoker set search_path = public as $$
declare prev uuid; rid uuid;
begin
  select id into prev from pf_study_runs where group_name = p_group order by created_at desc limit 1;
  update pf_study_runs set status = 'archived', ended_at = now() where group_name = p_group and status in ('active', 'draft');
  insert into pf_study_runs (group_name, name, started_on, status)
  values (p_group, btrim(p_name), coalesce(p_start, current_date), 'active') returning id into rid;
  if prev is not null then
    insert into pf_study_run_items (run_id, topic, subtopic, day)
    select rid, topic, subtopic, day from pf_study_run_items where run_id = prev;
  end if;
  return rid;
end $$;

-- Puts every topic that is not in the plan yet onto new days at the end, p_per_day per day.
create or replace function public.pf_study_autofill(p_run uuid, p_per_day int)
returns int language plpgsql security invoker set search_path = public as $$
declare r public.pf_study_runs%rowtype; base int; added int;
begin
  if coalesce(p_per_day, 0) < 1 then raise exception 'Use at least 1 topic per day'; end if;
  select * into r from pf_study_runs where id = p_run;
  if not found then raise exception 'Plan not found'; end if;
  select coalesce(max(day), 0) into base from pf_study_run_items where run_id = p_run;
  insert into pf_study_run_items (run_id, topic, subtopic, day)
  select p_run, q.topic, q.subtopic, base + ((q.rn - 1) / p_per_day)::int + 1
    from (select u.topic, u.subtopic, row_number() over (order by u.p, u.topic, u.subtopic) as rn
            from (select s.topic, s.subtopic, min(s.pos) as p
                    from pf_study s
                   where s.group_name = r.group_name
                     and not exists (select 1 from pf_study_run_items i
                                      where i.run_id = p_run and i.topic = s.topic and i.subtopic = s.subtopic)
                   group by s.topic, s.subtopic) u) q;
  get diagnostics added = row_count;
  return added;
end $$;

revoke all on function public.pf_study_restart(text, text, date), public.pf_study_autofill(uuid, int) from public, anon;
grant execute on function public.pf_study_restart(text, text, date), public.pf_study_autofill(uuid, int) to authenticated;

select count(*) as rounds from public.pf_study_runs;
