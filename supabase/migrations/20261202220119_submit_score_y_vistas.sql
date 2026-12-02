-- Spec 06: función submit_score (única vía de escritura) y vistas de ranking.

create function public.submit_score(p_game_id text, p_player_name text, p_score integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := upper(btrim(coalesce(p_player_name, '')));
begin
  if p_score is null or p_score < 0 or p_score > 9999999 then
    raise exception 'puntaje fuera de rango' using errcode = '22023';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 10 then
    raise exception 'nombre invalido' using errcode = '22023';
  end if;
  if not exists (select 1 from public.games g where g.id = p_game_id) then
    raise exception 'juego inexistente' using errcode = '22023';
  end if;

  insert into public.scores (game_id, player_name, score)
  values (p_game_id, v_name, p_score);
end;
$$;

revoke all on function public.submit_score(text, text, integer) from public;
grant execute on function public.submit_score(text, text, integer) to anon, authenticated;

create view public.game_best_scores with (security_invoker = true) as
select distinct on (s.game_id, s.player_name)
  s.game_id,
  s.player_name,
  s.score,
  s.created_at as achieved_at
from public.scores s
order by s.game_id, s.player_name, s.score desc, s.created_at asc;

create view public.game_ranking with (security_invoker = true) as
select
  b.game_id,
  b.player_name,
  b.score,
  b.achieved_at,
  row_number() over (
    partition by b.game_id
    order by b.score desc, b.achieved_at asc, b.player_name asc
  ) as rank
from public.game_best_scores b;

create view public.global_ranking with (security_invoker = true) as
select
  t.player_name,
  t.total_score,
  t.games_played,
  row_number() over (order by t.total_score desc, t.player_name asc) as rank
from (
  select b.player_name, sum(b.score)::bigint as total_score, count(*)::int as games_played
  from public.game_best_scores b
  group by b.player_name
) t;

create view public.game_stats with (security_invoker = true) as
select
  g.id as game_id,
  count(s.id)::int as plays,
  coalesce(max(s.score), 0) as best_score
from public.games g
left join public.scores s on s.game_id = g.id
group by g.id;

revoke all on public.game_best_scores, public.game_ranking, public.global_ranking, public.game_stats from anon, authenticated;
grant select on public.game_best_scores, public.game_ranking, public.global_ranking, public.game_stats to anon, authenticated;
