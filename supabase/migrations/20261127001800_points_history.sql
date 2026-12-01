-- Points history with the name of whoever triggered or approved each row.
-- Students and trainers cannot read other people's profiles, so this
-- returns just the display name, after the same access check as the ledger.
create or replace function public.points_history(p_student uuid, p_limit int default 200)
returns table (id uuid, created_at timestamptz, points int, requested_points int, kind text, rule_key text, rule_version int,
               source_type text, reason text, reversed_at timestamptz, reverses_id uuid, actor_name text)
language sql stable security definer set search_path = public, pg_temp as $$
  select t.id, t.created_at, t.points, t.requested_points, t.kind, t.rule_key, t.rule_version, t.source_type, t.reason,
         t.reversed_at, t.reverses_id,
         case when t.created_by is null then 'System' else coalesce(nullif(p.full_name, ''), p.email, 'Staff') end
  from public.points_transactions t
  left join public.profiles p on p.id = t.created_by
  where t.student_id = p_student
    and ((select public.is_admin()) or p_student = (select public.my_student_id())
         or p_student = any ((select public.my_taught_student_ids())::uuid[]))
  order by t.created_at desc
  limit least(greatest(p_limit, 1), 1000);
$$;
revoke execute on function public.points_history(uuid, int) from public, anon;
grant execute on function public.points_history(uuid, int) to authenticated;

-- Earned / deducted count only rows that still stand (a reversed row and its
-- reversal cancel out), so balance = earned - deducted (+ any capped corrections).
create or replace view public.student_points_summary with (security_invoker = true) as
  select student_id,
         coalesce(sum(points), 0)::int as balance,
         coalesce(sum(points) filter (where points > 0 and kind <> 'reversal' and reversed_at is null), 0)::int as earned,
         coalesce(-sum(points) filter (where points < 0 and kind <> 'reversal' and reversed_at is null), 0)::int as deducted,
         (coalesce(sum(points), 0)
          - coalesce(sum(points) filter (where kind <> 'reversal' and reversed_at is null), 0))::int as corrections,
         count(*)::int as transactions
  from public.points_transactions group by student_id;
