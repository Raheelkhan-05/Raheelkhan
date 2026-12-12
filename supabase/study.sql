create table if not exists public.pf_study (
  id bigint generated always as identity primary key,
  group_name text not null, topic text not null, subtopic text not null,
  kind text not null check (kind in ('explanation','example','scenario','question','revision')),
  level text not null default '',
  title text not null default '', body text not null default '', answer text not null default '',
  revise boolean not null default false,
  hash text generated always as (md5(body || chr(10) || answer)) stored,
  unique (group_name, topic, subtopic, kind, title, hash)
);
alter table public.pf_study enable row level security;
revoke all on public.pf_study from anon;
grant select, insert, update, delete on public.pf_study to authenticated;
drop policy if exists "study admin" on public.pf_study;
create policy "study admin" on public.pf_study for all to authenticated
  using (public.pf_is_admin()) with check (public.pf_is_admin());

insert into storage.buckets (id, name, public, file_size_limit)
values ('portfolio-study','portfolio-study', false, 20971520) on conflict (id) do nothing;
drop policy if exists "study files" on storage.objects;
create policy "study files" on storage.objects for all to authenticated
  using (bucket_id = 'portfolio-study' and public.pf_is_admin())
  with check (bucket_id = 'portfolio-study' and public.pf_is_admin());

alter table public.pf_study add column if not exists pos bigint not null
  default (extract(epoch from clock_timestamp()) * 1000000)::bigint;

create or replace function public.pf_study_reorder(p_ids bigint[]) returns void
language sql security invoker set search_path = public as $$
  update pf_study s set pos = o.n from unnest(p_ids) with ordinality as o(id, n) where s.id = o.id;
$$;

-- One transaction: a failed import changes nothing.
create or replace function public.pf_study_import(p_group text, p_rows jsonb, p_replace boolean) returns void
language plpgsql security invoker set search_path = public as $$
declare marked text[] := '{}';
begin
  if p_replace then
    select coalesce(array_agg(jsonb_build_array(topic, subtopic, kind, title)::text), '{}') into marked
      from pf_study where group_name = p_group and revise;
    delete from pf_study s using jsonb_to_recordset(p_rows) as r(topic text, subtopic text)
      where s.group_name = p_group and s.topic = r.topic and s.subtopic = r.subtopic;
  end if;
  insert into pf_study (group_name, topic, subtopic, kind, level, title, body, answer, revise, pos)
  select p_group, v->>'topic', v->>'subtopic', v->>'kind', v->>'level', v->>'title', v->>'body', v->>'answer',
    jsonb_build_array(v->>'topic', v->>'subtopic', v->>'kind', v->>'title')::text = any(marked),
    (extract(epoch from clock_timestamp()) * 1000000)::bigint + n
  from jsonb_array_elements(p_rows) with ordinality as e(v, n)
  on conflict do nothing;
end $$;
revoke all on function public.pf_study_reorder(bigint[]), public.pf_study_import(text, jsonb, boolean) from public, anon;
grant execute on function public.pf_study_reorder(bigint[]), public.pf_study_import(text, jsonb, boolean) to authenticated;

select count(*) as study_rows from public.pf_study;
