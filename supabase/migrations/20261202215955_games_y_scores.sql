-- Spec 06: tablas games y scores, RLS y siembra de los 9 juegos.

create table public.games (
  id    text primary key,
  title text not null,
  cat   text not null check (cat in ('ARCADE','PUZZLE','SHOOTER','VERSUS')),
  color text not null check (color in ('cyan','magenta','yellow','green'))
);

create table public.scores (
  id          bigint generated always as identity primary key,
  game_id     text not null references public.games (id),
  player_name text not null
    check (player_name = upper(btrim(player_name)) and char_length(player_name) between 1 and 10),
  score       integer not null check (score between 0 and 9999999),
  created_at  timestamptz not null default now()
);
create index scores_game_score_idx on public.scores (game_id, score desc);

alter table public.games  enable row level security;
alter table public.scores enable row level security;

create policy "games_select_publico"  on public.games  for select to anon, authenticated using (true);
create policy "scores_select_publico" on public.scores for select to anon, authenticated using (true);

-- Solo lectura para anon/authenticated; la escritura va por submit_score.
revoke all on public.games  from anon, authenticated;
revoke all on public.scores from anon, authenticated;
grant select on public.games  to anon, authenticated;
grant select on public.scores to anon, authenticated;

insert into public.games (id, title, cat, color) values
  ('bloque-buster', 'BLOQUE BUSTER', 'ARCADE',  'cyan'),
  ('caida',         'CAÍDA',         'PUZZLE',  'magenta'),
  ('serpentina',    'SERPENTINA',    'ARCADE',  'green'),
  ('gloton',        'GLOTÓN',        'ARCADE',  'yellow'),
  ('invasores',     'INVASORES',     'SHOOTER', 'green'),
  ('rocas',         'ROCAS',         'SHOOTER', 'yellow'),
  ('ranaria',       'RANARIA',       'ARCADE',  'green'),
  ('duelo-pixel',   'DUELO PIXEL',   'VERSUS',  'cyan'),
  ('asteroids',     'ASTEROIDS',     'SHOOTER', 'cyan');
