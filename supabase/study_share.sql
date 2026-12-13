-- Run after study.sql. Private share links for study notes.
create table if not exists public.pf_study_shares (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,            -- only a hash is stored, never the link itself
  label text not null,                        -- who it is for; shown as a watermark
  group_name text not null,
  topic text,
  subtopic text,
  expires_at timestamptz,
  revoked boolean not null default false,
  views int not null default 0,
  last_viewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.pf_study_shares enable row level security;
revoke all on public.pf_study_shares from anon;
grant select, update, delete on public.pf_study_shares to authenticated;
drop policy if exists "shares admin" on public.pf_study_shares;
create policy "shares admin" on public.pf_study_shares for all to authenticated
  using (public.pf_is_admin()) with check (public.pf_is_admin());

create or replace function public.pf_study_share_create(p_label text, p_group text, p_topic text, p_subtopic text, p_days int)
returns text language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.pf_is_admin() then raise exception 'Not allowed'; end if;
  if btrim(coalesce(p_label, '')) = '' then raise exception 'A label is required'; end if;
  t := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.pf_study_shares (token_hash, label, group_name, topic, subtopic, expires_at)
  values (encode(sha256(convert_to(t, 'utf8')), 'hex'), btrim(p_label), p_group, nullif(p_topic, ''), nullif(p_subtopic, ''),
          case when coalesce(p_days, 0) > 0 then now() + make_interval(days => p_days) end);
  return t;
end $$;

create or replace function public.pf_study_share_view(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.pf_study_shares%rowtype;
begin
  select * into s from public.pf_study_shares
   where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex')
     and not revoked and (expires_at is null or expires_at > now());
  if not found then return null; end if;
  update public.pf_study_shares set views = views + 1, last_viewed_at = now() where id = s.id;
  return jsonb_build_object(
    'label', s.label,
    'title', coalesce(s.subtopic, s.topic, s.group_name),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'topic', r.topic, 'subtopic', r.subtopic, 'kind', r.kind,
             'level', r.level, 'title', r.title, 'body', r.body, 'answer', r.answer) order by r.pos, r.id)
        from public.pf_study r
       where r.group_name = s.group_name
         and (s.topic is null or r.topic = s.topic)
         and (s.subtopic is null or r.subtopic = s.subtopic)), '[]'::jsonb));
end $$;

revoke all on function public.pf_study_share_create(text, text, text, text, int), public.pf_study_share_view(text) from public, anon;
grant execute on function public.pf_study_share_create(text, text, text, text, int) to authenticated;
grant execute on function public.pf_study_share_view(text) to anon, authenticated;

select count(*) as share_links from public.pf_study_shares;
