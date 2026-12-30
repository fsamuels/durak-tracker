-- Durak Tracker — "Joey out"
-- A house rule: a player who uses up their last cards while defending is out on
-- the spot. It records HOW someone went out, so it can accompany first out or
-- last out, any number of players per game can have it, and the durak can't.

alter table game_players
  add column is_joey_out boolean not null default false,
  add constraint game_players_durak_not_joey_out
    check (not (is_durak and is_joey_out));

-- "No Joey outs" and "not recorded" look the same on a row, so games carry a
-- flag saying whether it was being recorded when the game was finished. It is
-- false for every game that already exists. Rates count games that have the flag
-- or have a Joey out on them (an older game edited to add one); the second part
-- is derived in the stats RPCs, so undoing such an edit undoes its effect.
alter table games
  add column joey_out_tracked boolean not null default false;

-- Clients may only write granted columns, and finish_game runs as the caller.
grant update (joey_out_tracked) on games to authenticated;

-- Roster RPCs: same signatures; each participant may now carry "is_joey_out".

create or replace function finish_game(
  p_game_id      uuid,
  p_participants jsonb,
  p_trump_suit   trump_suit default null,
  p_deck_count   int        default null,
  p_notes        text       default null
)
returns games
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_game games;
begin
  if v_uid is null then
    raise exception 'must be authenticated' using errcode = '42501';
  end if;

  -- Lock, write the roster, then complete the game last: once it is completed,
  -- only its logger may touch the roster (see harden_write_paths).
  select * into v_game
  from games
  where id = p_game_id and status = 'in_progress' and deleted_at is null
  for update;

  if not found then
    raise exception 'No in-progress game % to finish', p_game_id
      using errcode = 'no_data_found';
  end if;

  -- Reconcile the roster: set outcomes on existing rows, add new players, drop
  -- any starter no longer in the final roster.
  -- Clear every flag first: the one-per-game partial unique indexes are checked
  -- row by row, so moving a role (or the card) to another player could otherwise
  -- collide before the previous holder is rewritten.
  update game_players
  set is_durak = false, is_first_out = false, is_last_out = false,
      is_greg_card = false, is_joey_out = false
  where game_id = v_game.id;

  insert into game_players (
    game_id, player_id, is_durak, is_first_out, is_last_out, is_greg_card,
    is_joey_out
  )
  select
    v_game.id,
    (e ->> 'player_id')::uuid,
    coalesce((e ->> 'is_durak')::boolean, false),
    coalesce((e ->> 'is_first_out')::boolean, false),
    coalesce((e ->> 'is_last_out')::boolean, false),
    coalesce((e ->> 'is_greg_card')::boolean, false),
    coalesce((e ->> 'is_joey_out')::boolean, false)
  from jsonb_array_elements(p_participants) as e
  on conflict (game_id, player_id) do update set
    is_durak     = excluded.is_durak,
    is_first_out = excluded.is_first_out,
    is_last_out  = excluded.is_last_out,
    is_greg_card = excluded.is_greg_card,
    is_joey_out  = excluded.is_joey_out;

  delete from game_players
  where game_id = v_game.id
    and player_id not in (
      select (e ->> 'player_id')::uuid
      from jsonb_array_elements(p_participants) as e
    );

  update games
  set
    status     = 'completed',
    -- Only when the client sent the field: an app version that predates it says
    -- nothing about Joey outs, which must not be stored as "none happened".
    joey_out_tracked = exists (
      select 1 from jsonb_array_elements(p_participants) as x
      where x ? 'is_joey_out'
    ),
    ended_at   = now(),
    trump_suit = p_trump_suit,
    deck_count = p_deck_count,
    notes      = nullif(trim(p_notes), '')
  where id = v_game.id
  returning * into v_game;

  return v_game;
end;
$$;

create or replace function update_game(
  p_game_id      uuid,
  p_participants jsonb,
  p_trump_suit   trump_suit default null,
  p_deck_count   int        default null,
  p_notes        text       default null
)
returns games
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_game games;
begin
  if v_uid is null then
    raise exception 'must be authenticated' using errcode = '42501';
  end if;

  -- Details only; status stays in_progress and ended_at is left alone.
  update games
  set
    trump_suit = p_trump_suit,
    deck_count = p_deck_count,
    notes      = nullif(trim(p_notes), '')
  where id = p_game_id and status = 'in_progress'
  returning * into v_game;

  if not found then
    raise exception 'No in-progress game % to update', p_game_id
      using errcode = 'no_data_found';
  end if;

  -- Reconcile the roster: set outcomes on existing rows, add new players, drop
  -- anyone no longer present (mirrors finish_game's reconciliation).
  -- Clear every flag first: the one-per-game partial unique indexes are checked
  -- row by row, so moving a role (or the card) to another player could otherwise
  -- collide before the previous holder is rewritten.
  update game_players
  set is_durak = false, is_first_out = false, is_last_out = false,
      is_greg_card = false, is_joey_out = false
  where game_id = v_game.id;

  insert into game_players (
    game_id, player_id, is_durak, is_first_out, is_last_out, is_greg_card,
    is_joey_out
  )
  select
    v_game.id,
    (e ->> 'player_id')::uuid,
    coalesce((e ->> 'is_durak')::boolean, false),
    coalesce((e ->> 'is_first_out')::boolean, false),
    coalesce((e ->> 'is_last_out')::boolean, false),
    coalesce((e ->> 'is_greg_card')::boolean, false),
    coalesce((e ->> 'is_joey_out')::boolean, false)
  from jsonb_array_elements(p_participants) as e
  on conflict (game_id, player_id) do update set
    is_durak     = excluded.is_durak,
    is_first_out = excluded.is_first_out,
    is_last_out  = excluded.is_last_out,
    is_greg_card = excluded.is_greg_card,
    is_joey_out  = excluded.is_joey_out;

  delete from game_players
  where game_id = v_game.id
    and player_id not in (
      select (e ->> 'player_id')::uuid
      from jsonb_array_elements(p_participants) as e
    );

  return v_game;
end;
$$;

create or replace function edit_completed_game(
  p_game_id      uuid,
  p_participants jsonb,
  p_started_at   timestamptz,
  p_ended_at     timestamptz,
  p_trump_suit   trump_suit default null,
  p_deck_count   int        default null,
  p_notes        text       default null
)
returns games
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_game games;
begin
  if v_uid is null then
    raise exception 'must be authenticated' using errcode = '42501';
  end if;

  update games
  set
    started_at = p_started_at,
    ended_at   = p_ended_at,
    trump_suit = p_trump_suit,
    deck_count = p_deck_count,
    notes      = nullif(trim(p_notes), ''),
    updated_at = now()
  where id = p_game_id
    and status = 'completed'
    and deleted_at is null
    and logged_by = v_uid
  returning * into v_game;

  if not found then
    raise exception 'Game % not found, already deleted, or you are not the original logger', p_game_id
      using errcode = 'no_data_found';
  end if;

  -- Reconcile roster: upsert outcomes on existing rows, add new players, drop
  -- anyone no longer in the submitted list. Mirrors finish_game's reconciliation.
  -- Clear every flag first: the one-per-game partial unique indexes are checked
  -- row by row, so moving a role (or the card) to another player could otherwise
  -- collide before the previous holder is rewritten.
  update game_players
  set is_durak = false, is_first_out = false, is_last_out = false,
      is_greg_card = false, is_joey_out = false
  where game_id = v_game.id;

  insert into game_players (
    game_id, player_id, is_durak, is_first_out, is_last_out, is_greg_card,
    is_joey_out
  )
  select
    v_game.id,
    (e ->> 'player_id')::uuid,
    coalesce((e ->> 'is_durak')::boolean, false),
    coalesce((e ->> 'is_first_out')::boolean, false),
    coalesce((e ->> 'is_last_out')::boolean, false),
    coalesce((e ->> 'is_greg_card')::boolean, false),
    coalesce((e ->> 'is_joey_out')::boolean, false)
  from jsonb_array_elements(p_participants) as e
  on conflict (game_id, player_id) do update set
    is_durak     = excluded.is_durak,
    is_first_out = excluded.is_first_out,
    is_last_out  = excluded.is_last_out,
    is_greg_card = excluded.is_greg_card,
    is_joey_out  = excluded.is_joey_out;

  delete from game_players
  where game_id = v_game.id
    and player_id not in (
      select (e ->> 'player_id')::uuid
      from jsonb_array_elements(p_participants) as e
    );

  -- Deferred integrity (>= 3 players, exactly one durak) fires at COMMIT.
  return v_game;
end;
$$;

-- Stats: Joey out counts, the tracked-games denominator, and a recent_form flag.

create or replace function group_stats(p_group_id uuid, p_window text default 'all')
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with win as (
    -- Start-of-period boundary as an instant, computed in the group's timezone
    -- so the bucket edges land on local midnight regardless of viewer location.
    select case lower(coalesce(p_window, 'all'))
      when 'week'  then date_trunc('week',  now() at time zone gr.timezone) at time zone gr.timezone
      when 'month' then date_trunc('month', now() at time zone gr.timezone) at time zone gr.timezone
      when 'year'  then date_trunc('year',  now() at time zone gr.timezone) at time zone gr.timezone
      else null
    end as cutoff
    from groups gr
    where gr.id = p_group_id
  ),
  g as (
    select id, started_at, ended_at, trump_suit,
      joey_out_tracked or exists (
        select 1 from game_players x
        where x.game_id = games.id and x.is_joey_out
      ) as joey_out_tracked
    from games, win
    where group_id = p_group_id
      and status = 'completed'
      and deleted_at is null
      and (win.cutoff is null or started_at >= win.cutoff)
  ),
  -- Games where the Greg card was recorded, and whether its holder lost.
  greg as (
    select gp.game_id, gp.is_durak
    from g
    join game_players gp on gp.game_id = g.id and gp.is_greg_card
  ),
  per_player as (
    select
      p.id           as player_id,
      p.display_name as display_name,
      count(*)                                as games_played,
      count(*) filter (where gp.is_durak)     as durak_count,
      count(*) filter (where gp.is_first_out) as first_out_count,
      count(*) filter (where gp.is_last_out)  as last_out_count,
      count(*) filter (where gp.is_greg_card) as greg_card_count,
      count(*) filter (where t.game_id is not null) as greg_tracked_games,
      count(*) filter (where gp.is_greg_card and gp.is_durak) as greg_durak_count,
      count(*) filter (where gp.is_joey_out) as joey_out_count,
      count(*) filter (where g.joey_out_tracked) as joey_tracked_games
    from g
    join game_players gp on gp.game_id = g.id
    join players p       on p.id = gp.player_id
    left join greg t     on t.game_id = g.id
    group by p.id, p.display_name
  ),
  trump as (
    select trump_suit::text as suit, count(*) as cnt
    from g
    where trump_suit is not null
    group by trump_suit
  ),
  last_game as (
    select id, started_at from g order by started_at desc, id desc limit 1
  ),
  last_durak as (
    select p.id as player_id, p.display_name, lg.started_at
    from last_game lg
    join game_players gp on gp.game_id = lg.id and gp.is_durak
    join players p       on p.id = gp.player_id
  ),
  -- Unordered player pairs per game (a < b), aggregated to find the duo that
  -- has shared the most completed games — the group's "biggest rivalry".
  rivalry as (
    select
      a.player_id as p1,
      b.player_id as p2,
      count(*)                            as games_together,
      count(*) filter (where a.is_durak)  as p1_durak_count,
      count(*) filter (where b.is_durak)  as p2_durak_count
    from g
    join game_players a on a.game_id = g.id
    join game_players b on b.game_id = g.id and b.player_id > a.player_id
    group by a.player_id, b.player_id
    order by games_together desc, p1, p2
    limit 1
  )
  select jsonb_build_object(
    'games_played', (select count(*) from g),
    'games_with_duration', (select count(*) from g where ended_at is not null),
    'avg_duration_seconds', (
      select avg(extract(epoch from (ended_at - started_at)))
      from g
      where ended_at is not null
    ),
    'longest_game_seconds', (
      select max(extract(epoch from (ended_at - started_at)))
      from g
      where ended_at is not null
    ),
    'shortest_game_seconds', (
      select min(extract(epoch from (ended_at - started_at)))
      from g
      where ended_at is not null
    ),
    'greg_tracked_games', (select count(*) from greg),
    'greg_durak_games', (select count(*) from greg where is_durak),
    'trump_frequency', coalesce((
      select jsonb_agg(
        jsonb_build_object('suit', suit, 'count', cnt)
        order by cnt desc, suit
      )
      from trump
    ), '[]'::jsonb),
    'players', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'player_id', player_id,
          'display_name', display_name,
          'games_played', games_played,
          'durak_count', durak_count,
          'first_out_count', first_out_count,
          'last_out_count', last_out_count,
          'greg_card_count', greg_card_count,
          'greg_tracked_games', greg_tracked_games,
          'greg_durak_count', greg_durak_count,
          'joey_out_count', joey_out_count,
          'joey_tracked_games', joey_tracked_games
        )
        order by durak_count desc, display_name
      )
      from per_player
    ), '[]'::jsonb),
    'player_game_count', (
      select jsonb_build_object(
        'min', min(games_played),
        'max', max(games_played),
        'avg', avg(games_played)
      )
      from per_player
    ),
    'last_durak', (
      select jsonb_build_object(
        'player_id', player_id,
        'display_name', display_name,
        'started_at', started_at
      )
      from last_durak
    ),
    'biggest_rivalry', (
      select jsonb_build_object(
        'player_a_id', r.p1,
        'player_a_name', pa.display_name,
        'player_a_durak_count', r.p1_durak_count,
        'player_b_id', r.p2,
        'player_b_name', pb.display_name,
        'player_b_durak_count', r.p2_durak_count,
        'games_together', r.games_together
      )
      from rivalry r
      join players pa on pa.id = r.p1
      join players pb on pb.id = r.p2
    )
  );
$$;

create or replace function player_stats(
  p_group_id  uuid,
  p_player_id uuid,
  p_window    text default 'all'
)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with win as (
    select case lower(coalesce(p_window, 'all'))
      when 'week'  then date_trunc('week',  now() at time zone gr.timezone) at time zone gr.timezone
      when 'month' then date_trunc('month', now() at time zone gr.timezone) at time zone gr.timezone
      when 'year'  then date_trunc('year',  now() at time zone gr.timezone) at time zone gr.timezone
      else null
    end as cutoff
    from groups gr
    where gr.id = p_group_id
  ),
  -- All-time participated games, ordered, for streaks and recent form.
  seq as (
    select
      gp.is_durak,
      gp.is_first_out,
      gp.is_last_out,
      gp.is_greg_card,
      gp.is_joey_out,
      g.joey_out_tracked or exists (
        select 1 from game_players x
        where x.game_id = g.id and x.is_joey_out
      ) as joey_out_tracked,
      exists (
        select 1 from game_players x
        where x.game_id = g.id and x.is_greg_card
      ) as greg_tracked,
      g.started_at,
      row_number() over (order by g.started_at, g.id) as rn
    from games g
    join game_players gp on gp.game_id = g.id and gp.player_id = p_player_id
    where g.group_id = p_group_id
      and g.status = 'completed'
      and g.deleted_at is null
  ),
  -- Windowed subset, for the headline counts.
  wseq as (
    select s.* from seq s, win where win.cutoff is null or s.started_at >= win.cutoff
  ),
  totals as (
    select
      count(*)                                as games_played,
      count(*) filter (where is_durak)        as durak_count,
      count(*) filter (where is_first_out)    as first_out_count,
      count(*) filter (where is_last_out)     as last_out_count,
      count(*) filter (where is_greg_card)    as greg_card_count,
      count(*) filter (where greg_tracked)    as greg_tracked_games,
      count(*) filter (where is_greg_card and is_durak) as greg_durak_count,
      count(*) filter (where is_joey_out)     as joey_out_count,
      count(*) filter (where joey_out_tracked) as joey_tracked_games
    from wseq
  ),
  durak_islands as (
    select count(*) as len
    from (
      select rn - row_number() over (order by rn) as grp
      from seq
      where is_durak
    ) t
    group by grp
  ),
  win_islands as (
    select count(*) as len
    from (
      select rn - row_number() over (order by rn) as grp
      from seq
      where is_first_out
    ) t
    group by grp
  )
  select jsonb_build_object(
    'games_played',    (select games_played    from totals),
    'durak_count',     (select durak_count     from totals),
    'first_out_count', (select first_out_count from totals),
    'last_out_count',  (select last_out_count  from totals),
    'greg_card_count',    (select greg_card_count    from totals),
    'greg_tracked_games', (select greg_tracked_games from totals),
    'greg_durak_count',   (select greg_durak_count   from totals),
    'joey_out_count',     (select joey_out_count     from totals),
    'joey_tracked_games', (select joey_tracked_games from totals),
    'longest_durak_streak', coalesce((select max(len) from durak_islands), 0),
    'current_durak_streak', (
      select count(*)
      from seq
      where is_durak
        and rn > coalesce((select max(rn) from seq where not is_durak), 0)
    ),
    'longest_win_streak', coalesce((select max(len) from win_islands), 0),
    'current_win_streak', (
      select count(*)
      from seq
      where is_first_out
        and rn > coalesce((select max(rn) from seq where not is_first_out), 0)
    ),
    'recent_form', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'result', case
            when is_durak then 'durak'
            when is_first_out then 'first_out'
            when is_last_out then 'last_out'
            else 'middle'
          end,
          'joey_out', is_joey_out,
          'started_at', started_at
        )
        order by rn desc
      )
      from (select * from seq order by rn desc limit 10) r
    ), '[]'::jsonb)
  );
$$;
