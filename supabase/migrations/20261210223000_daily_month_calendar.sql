-- Month calendar on the Daily page (10 Dec 2026), after the monthly calendar on Sudoku.com.
-- Returns the caller's own completed main Dailies for one UTC month, with the same rule as the
-- streak card (continuity.days in get_my_brainilab_progression). Read-only; own rows only.
create or replace function public.get_my_daily_calendar(p_month date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_today date := (now() at time zone 'utc')::date;
  v_this_month date := date_trunc('month', v_today)::date;
  v_start date := date_trunc('month', coalesce(p_month, v_today))::date;
  v_end date;
begin
  if v_user is null then
    raise exception 'Sign in required' using errcode = '28000';
  end if;
  if v_start > v_this_month or v_start < (v_this_month - interval '12 months')::date then
    raise exception 'Month out of range' using errcode = '22023';
  end if;
  v_end := least((v_start + interval '1 month' - interval '1 day')::date, v_today);
  return jsonb_build_object(
    'month', to_char(v_start, 'YYYY-MM'),
    'today', v_today,
    'days', coalesce((
      select jsonb_agg(ds.stat_date order by ds.stat_date)
      from public.player_daily_stats ds
      where ds.user_id = v_user
        and ds.stat_date between v_start and v_end
        and coalesce(ds.daily_games_completed, 0) > 0
        and (ds.stat_date < public.brainilab_daily_choice_starts() or coalesce(ds.full_daily, false))
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_my_daily_calendar(date) from public, anon, authenticated;
grant execute on function public.get_my_daily_calendar(date) to authenticated;
