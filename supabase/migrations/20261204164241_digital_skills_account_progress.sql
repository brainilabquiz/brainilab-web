create table public.digital_skills_progress (
  account_id uuid not null references auth.users(id) on delete cascade,
  course_slug text not null check (course_slug in (
    'accessible-web-design', 'digital-safety', 'practical-generative-ai-literacy',
    'python-automation', 'spreadsheet-data-analysis'
  )),
  attempts jsonb not null default '{}'::jsonb
    check (jsonb_typeof(attempts) = 'object' and octet_length(attempts::text) <= 16000),
  cursor jsonb
    check (cursor is null or (jsonb_typeof(cursor) = 'object' and octet_length(cursor::text) <= 160)),
  primary key (account_id, course_slug)
);

alter table public.digital_skills_progress enable row level security;
revoke all on public.digital_skills_progress from public, anon, authenticated;
grant select, insert on public.digital_skills_progress to authenticated;
grant update (attempts, cursor) on public.digital_skills_progress to authenticated;

create policy digital_skills_read_own on public.digital_skills_progress
  for select to authenticated
  using (account_id = (select auth.uid())
    and (select coalesce(auth.jwt() ->> 'is_anonymous', 'false')) = 'false');

create policy digital_skills_insert_own on public.digital_skills_progress
  for insert to authenticated
  with check (account_id = (select auth.uid())
    and (select coalesce(auth.jwt() ->> 'is_anonymous', 'false')) = 'false');

create policy digital_skills_update_own on public.digital_skills_progress
  for update to authenticated
  using (account_id = (select auth.uid())
    and (select coalesce(auth.jwt() ->> 'is_anonymous', 'false')) = 'false')
  with check (account_id = (select auth.uid())
    and (select coalesce(auth.jwt() ->> 'is_anonymous', 'false')) = 'false');

create function public.merge_digital_skills_progress(
  p_account uuid, p_course text, p_attempts jsonb, p_cursor jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  latest_allowed numeric := floor(extract(epoch from clock_timestamp()) * 1000) + 600000;
  saved jsonb;
begin
  if owner_id is null or p_account is distinct from owner_id
    or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'Sign in to save your course progress' using errcode = '42501';
  end if;

  if p_attempts is null or jsonb_typeof(p_attempts) <> 'object'
    or octet_length(p_attempts::text) > 16000 then
    raise exception 'Invalid practice answers' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_each(p_attempts)) > 48 or exists (
    select 1
    from jsonb_each(p_attempts) as entry(id, value)
    where id !~ '^[a-z0-9][a-z0-9-]{0,80}:(applied-v1|review-[12]-v1)$'
      or case when jsonb_typeof(value) = 'object' then
        coalesce(jsonb_typeof(value -> 'choice') <> 'number' or (value ->> 'choice') !~ '^[0-2]$', true)
        or coalesce(jsonb_typeof(value -> 'checked') <> 'boolean', true)
        or coalesce(jsonb_typeof(value -> 'passed') <> 'boolean', true)
        or case when jsonb_typeof(value -> 'at') = 'number' and value ->> 'at' ~ '^[0-9]{1,16}$'
          then (value ->> 'at')::numeric > latest_allowed else true end
        or value - array['choice','checked','passed','at'] <> '{}'::jsonb
      else true end
  ) then
    raise exception 'Invalid practice answer' using errcode = '22023';
  end if;
  if p_cursor is not null and (case when jsonb_typeof(p_cursor) = 'object' then
      coalesce(jsonb_typeof(p_cursor -> 'lesson') <> 'string' or (p_cursor ->> 'lesson') !~ '^[a-z0-9][a-z0-9-]{0,80}$', true)
      or case when jsonb_typeof(p_cursor -> 'at') = 'number' and p_cursor ->> 'at' ~ '^[0-9]{1,16}$'
        then (p_cursor ->> 'at')::numeric > latest_allowed else true end
      or p_cursor - array['lesson','at'] <> '{}'::jsonb
    else true end) then
    raise exception 'Invalid lesson position' using errcode = '22023';
  end if;

  insert into public.digital_skills_progress as existing (account_id, course_slug, attempts, cursor)
  values (owner_id, p_course, p_attempts, p_cursor)
  on conflict (account_id, course_slug) do update
    set attempts = existing.attempts || coalesce((
      select jsonb_object_agg(entry.id,
        jsonb_set(
          case when jsonb_typeof(existing.attempts -> entry.id -> 'at') = 'number'
            and existing.attempts -> entry.id -> 'at' >= entry.value -> 'at'
            then existing.attempts -> entry.id else entry.value end,
          '{passed}',
          to_jsonb(
            entry.value -> 'passed' = 'true'::jsonb
            or coalesce(existing.attempts -> entry.id -> 'passed' = 'true'::jsonb, false)
          )
        )
      )
      from jsonb_each(excluded.attempts) as entry(id, value)
    ), '{}'::jsonb),
    cursor = case when excluded.cursor is null then existing.cursor
      when jsonb_typeof(existing.cursor -> 'at') = 'number' and existing.cursor -> 'at' >= excluded.cursor -> 'at'
      then existing.cursor
      else excluded.cursor end
  returning jsonb_build_object('attempts', existing.attempts, 'cursor', existing.cursor) into saved;
  return saved;
end;
$$;

revoke all on function public.merge_digital_skills_progress(uuid, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.merge_digital_skills_progress(uuid, text, jsonb, jsonb) to authenticated;
