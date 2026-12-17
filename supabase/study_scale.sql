-- Keeps the notes quick as they grow. Safe to run again.
create index if not exists pf_study_group_pos_idx on public.pf_study (group_name, pos, id);
create index if not exists pf_study_group_topic_idx on public.pf_study (group_name, topic, subtopic);
analyze public.pf_study;
select group_name, count(*) as blocks, count(distinct topic) as topics, count(distinct (topic, subtopic)) as subtopics
  from public.pf_study group by group_name order by group_name;
