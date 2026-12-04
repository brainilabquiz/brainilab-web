create table public.digital_skills_workshop_progress (
  account_id uuid not null references auth.users (id) on delete cascade,
  course_slug text not null check (course_slug in (
    'accessible-web-design', 'digital-safety', 'practical-generative-ai-literacy',
    'python-automation', 'spreadsheet-data-analysis'
  )),
  steps jsonb not null default '{}'::jsonb,
  primary key (account_id, course_slug)
);

alter table public.digital_skills_workshop_progress enable row level security;
revoke all on table public.digital_skills_workshop_progress from public, anon, authenticated;
grant select, insert on table public.digital_skills_workshop_progress to authenticated;
grant update (steps) on table public.digital_skills_workshop_progress to authenticated;

create policy "Permanent account owners can read workshop progress"
  on public.digital_skills_workshop_progress for select to authenticated
  using (
    account_id = (select auth.uid())
    and (select coalesce(auth.jwt() ->> 'is_anonymous', 'false')) = 'false'
  );

create policy "Permanent account owners can create workshop progress"
  on public.digital_skills_workshop_progress for insert to authenticated
  with check (
    account_id = (select auth.uid())
    and (select coalesce(auth.jwt() ->> 'is_anonymous', 'false')) = 'false'
  );

create policy "Permanent account owners can update workshop progress"
  on public.digital_skills_workshop_progress for update to authenticated
  using (
    account_id = (select auth.uid())
    and (select coalesce(auth.jwt() ->> 'is_anonymous', 'false')) = 'false'
  )
  with check (
    account_id = (select auth.uid())
    and (select coalesce(auth.jwt() ->> 'is_anonymous', 'false')) = 'false'
  );

-- A conflicting insert validates its input, then the update validates the full merged object.
create function public.validate_digital_skills_workshop_steps()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  latest_allowed numeric := floor(extract(epoch from statement_timestamp()) * 1000) + 600000;
begin
  if jsonb_typeof(new.steps) is distinct from 'object' or octet_length(new.steps::text) > 16000 then
    raise exception using errcode = '22023', message = 'Invalid workshop checklist';
  end if;

  if (select count(*) from jsonb_each(new.steps)) > 96 or exists (
    select 1
      from jsonb_each(new.steps) as entry(id, state)
      where case
        when length(entry.id) > 100
          or entry.id !~ '^(capstone|work-[a-z0-9]+(-[a-z0-9]+)*):s(0[1-9]|[1-9][0-9])$'
          or jsonb_typeof(entry.state) is distinct from 'object' then true
        when entry.state - array['done', 'at'] <> '{}'::jsonb
          or jsonb_typeof(entry.state -> 'done') is distinct from 'boolean'
          or jsonb_typeof(entry.state -> 'at') is distinct from 'number'
          or entry.state ->> 'at' !~ '^[0-9]{1,16}$' then true
        else (entry.state ->> 'at')::numeric > latest_allowed
      end
  ) then
    raise exception using errcode = '22023', message = 'Invalid workshop checklist steps';
  end if;

  return new;
end;
$$;

create trigger validate_digital_skills_workshop_steps
  before insert or update of steps on public.digital_skills_workshop_progress
  for each row execute function public.validate_digital_skills_workshop_steps();

revoke all on function public.validate_digital_skills_workshop_steps() from public, anon, authenticated;

create function public.merge_digital_skills_workshop_progress(
  p_account uuid,
  p_course text,
  p_steps jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  saved jsonb;
begin
  if owner_id is null
    or p_account is distinct from owner_id
    or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'false' then
    raise exception using errcode = '42501', message = 'A matching permanent account is required';
  end if;

  if p_course is null or p_course not in (
    'accessible-web-design', 'digital-safety', 'practical-generative-ai-literacy',
    'python-automation', 'spreadsheet-data-analysis'
  ) or jsonb_typeof(p_steps) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'Invalid course or workshop checklist';
  end if;

  if p_steps = '{}'::jsonb then
    select progress.steps into saved
      from public.digital_skills_workshop_progress as progress
      where progress.account_id = owner_id and progress.course_slug = p_course;
    return jsonb_build_object('steps', coalesce(saved, '{}'::jsonb));
  end if;

  insert into public.digital_skills_workshop_progress as existing (account_id, course_slug, steps)
    values (owner_id, p_course, p_steps)
    on conflict (account_id, course_slug) do update
      set steps = existing.steps || (
        select jsonb_object_agg(entry.id, case
          when (existing.steps -> entry.id -> 'at') > (entry.state -> 'at')
            or (
              (existing.steps -> entry.id -> 'at') = (entry.state -> 'at')
              and (existing.steps -> entry.id -> 'done') = 'false'::jsonb
            )
          then existing.steps -> entry.id
          else entry.state
        end)
        from jsonb_each(excluded.steps) as entry(id, state)
      )
    returning existing.steps into saved;

  return jsonb_build_object('steps', saved);
end;
$$;

revoke all on function public.merge_digital_skills_workshop_progress(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.merge_digital_skills_workshop_progress(uuid, text, jsonb) to authenticated;
