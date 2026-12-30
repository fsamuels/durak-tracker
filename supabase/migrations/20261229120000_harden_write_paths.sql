-- Durak Tracker — harden write paths against direct PostgREST calls
--
-- Every signed-in user holds the anon key and their own JWT, so they can call
-- PostgREST directly and skip the server actions. The policies let any group
-- member write any column of a row they could see, which allowed an ordinary
-- member to delete or rewrite completed games, take over another member's
-- player, forge claim links across groups, and more.
--
-- Two tools do most of the work here:
--   * Column-level grants: columns a client never needs to write (group_id,
--     logged_by, auth_user_id, expires_at, …) are simply not grantable to it.
--     A column REVOKE has no effect while a table-level grant exists, so each
--     block revokes the table-level privilege first.
--   * A trigger for the rules that depend on the row's previous state, which a
--     WITH CHECK expression cannot see.
-- SECURITY DEFINER RPCs and the service role are unaffected by either.

-- ============================================================================
-- GRANTS — anon never writes to a table; nobody needs TRUNCATE etc.
-- ============================================================================

revoke insert, update, delete, truncate, references, trigger
  on groups, group_members, players, games, game_players, player_claims
  from anon;
revoke truncate, references, trigger
  on groups, group_members, players, games, game_players, player_claims
  from authenticated;

-- ============================================================================
-- GROUPS + MEMBERSHIP
-- ============================================================================
-- Groups are created by create_group; memberships by create_group, claim_player
-- and admin_add_user_to_group (all SECURITY DEFINER). Direct inserts let an
-- owner add any account to a group without that person's consent.

revoke insert, update on groups from authenticated;
grant update (name, timezone, updated_at) on groups to authenticated;
drop policy groups_insert on groups;

revoke insert, update on group_members from authenticated;
grant update (role) on group_members to authenticated;
drop policy group_members_insert on group_members;

-- ============================================================================
-- PLAYERS — clients may add guests and rename; never link or move a player
-- ============================================================================
-- auth_user_id is only ever set by the definer RPCs above.

revoke insert, update, delete on players from authenticated;
grant insert (group_id, display_name) on players to authenticated;
grant update (display_name, updated_at) on players to authenticated;

-- A linked player's name belongs to that person; guests stay group-managed.
drop policy players_update on players;
create policy players_update on players
  for update to authenticated
  using (
    is_group_member(group_id)
    and (auth_user_id is null or auth_user_id = auth.uid())
  )
  with check (
    is_group_member(group_id)
    and (auth_user_id is null or auth_user_id = auth.uid())
  );

-- ============================================================================
-- GAMES — any member runs a game in progress; only its logger changes it after
-- ============================================================================

revoke insert, update on games from authenticated;
grant insert (
  group_id, started_at, ended_at, trump_suit, deck_count, notes, logged_by,
  status
) on games to authenticated;
grant update (
  started_at, ended_at, trump_suit, deck_count, notes, status, deleted_at,
  updated_at
) on games to authenticated;

-- Permissive policies are ORed, so this never narrowed games_update. What it did
-- do was let a logger who has since left the group keep updating its games.
drop policy games_soft_delete on games;

create function trg_games_client_update_rules()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Migrations, the service role and definer RPCs are trusted.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if old.deleted_at is not null then
    raise exception 'A deleted game cannot be changed' using errcode = '42501';
  end if;

  if old.status = 'completed' then
    if old.logged_by is distinct from auth.uid() then
      raise exception 'Only the person who logged a completed game can change it'
        using errcode = '42501';
    end if;
    -- Reopening would make the game deletable for good via games_delete.
    if new.status <> 'completed' then
      raise exception 'A completed game cannot be reopened'
        using errcode = '42501';
    end if;
  elsif new.deleted_at is not null then
    raise exception 'Only a completed game can be soft-deleted'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger games_client_update_rules
  before update on games
  for each row execute function trg_games_client_update_rules();

-- ============================================================================
-- GAME_PLAYERS — same rule for the roster, and players must be in the group
-- ============================================================================

create function can_edit_game_roster(p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from games g
    join group_members m on m.group_id = g.group_id
    where g.id = p_game_id
      and m.user_id = auth.uid()
      and g.deleted_at is null
      and (g.status = 'in_progress' or g.logged_by = auth.uid())
  );
$$;

revoke all on function can_edit_game_roster(uuid) from public, anon;
grant execute on function can_edit_game_roster(uuid) to authenticated;

drop policy game_players_insert on game_players;
drop policy game_players_update on game_players;
drop policy game_players_delete on game_players;

-- The players/games subquery runs under the caller's own RLS, which already
-- shows members every row it needs.
create policy game_players_insert on game_players
  for insert to authenticated
  with check (
    can_edit_game_roster(game_id)
    and exists (
      select 1
      from players p
      join games g on g.group_id = p.group_id
      where p.id = game_players.player_id
        and g.id = game_players.game_id
    )
  );

create policy game_players_update on game_players
  for update to authenticated
  using (can_edit_game_roster(game_id))
  with check (
    can_edit_game_roster(game_id)
    and exists (
      select 1
      from players p
      join games g on g.group_id = p.group_id
      where p.id = game_players.player_id
        and g.id = game_players.game_id
    )
  );

create policy game_players_delete on game_players
  for delete to authenticated
  using (can_edit_game_roster(game_id));

-- finish_game used to flip the status first and write the roster second. A
-- member finishing someone else's game would now lose roster access at the flip,
-- so lock the game, write the roster, and flip last. Otherwise unchanged.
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
  insert into game_players (
    game_id, player_id, is_durak, is_first_out, is_last_out
  )
  select
    v_game.id,
    (e ->> 'player_id')::uuid,
    coalesce((e ->> 'is_durak')::boolean, false),
    coalesce((e ->> 'is_first_out')::boolean, false),
    coalesce((e ->> 'is_last_out')::boolean, false)
  from jsonb_array_elements(p_participants) as e
  on conflict (game_id, player_id) do update set
    is_durak     = excluded.is_durak,
    is_first_out = excluded.is_first_out,
    is_last_out  = excluded.is_last_out;

  delete from game_players
  where game_id = v_game.id
    and player_id not in (
      select (e ->> 'player_id')::uuid
      from jsonb_array_elements(p_participants) as e
    );

  update games
  set
    status     = 'completed',
    ended_at   = now(),
    trump_suit = p_trump_suit,
    deck_count = p_deck_count,
    notes      = nullif(trim(p_notes), '')
  where id = v_game.id
  returning * into v_game;

  return v_game;
end;
$$;

-- ============================================================================
-- PLAYER_CLAIMS — no forged groups, no custom expiry, no links that outlive
-- the membership of whoever made them
-- ============================================================================

-- The claim's group must be the player's group.
alter table players
  add constraint players_id_group_id_key unique (id, group_id);
alter table player_claims
  drop constraint player_claims_player_id_fkey,
  add constraint player_claims_player_id_group_id_fkey
    foreign key (player_id, group_id) references players (id, group_id)
    on delete cascade;

revoke insert, update, delete on player_claims from authenticated;
grant insert (group_id, player_id, created_by) on player_claims
  to authenticated;

-- A token is a live credential, so only its creator can read it. Otherwise a
-- member could keep someone else's open link and use it after being removed.
drop policy player_claims_select on player_claims;
create policy player_claims_select on player_claims
  for select to authenticated
  using (is_group_member(group_id) and created_by = auth.uid());

create function trg_expire_claims_of_removed_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update player_claims
  set expires_at = least(expires_at, now())
  where group_id = old.group_id
    and created_by = old.user_id
    and claimed_at is null;
  return old;
end;
$$;

revoke all on function trg_expire_claims_of_removed_member()
  from public, anon, authenticated;

create trigger group_members_expire_claims
  after delete on group_members
  for each row execute function trg_expire_claims_of_removed_member();

-- ============================================================================
-- LENGTH LIMITS — the app's own limits, enforced where they can't be skipped
-- ============================================================================
-- Mirrors MAX_GROUP_NAME / MAX_PLAYER_NAME / the notes limit in
-- src/lib/validation.

alter table groups
  add constraint groups_name_length check (length(name) <= 60),
  add constraint groups_timezone_length check (length(timezone) <= 64);
alter table players
  add constraint players_display_name_length check (length(display_name) <= 60);
alter table games
  add constraint games_notes_length check (length(notes) <= 2000);

-- ============================================================================
-- AVATARS — read the provider's data, not the user-editable copy
-- ============================================================================
-- Anyone can set auth.users.raw_user_meta_data on themselves (auth.updateUser),
-- so a member could point their avatar at a server that logs every viewer's IP.
-- auth.identities.identity_data is written only by the OAuth sign-in. With
-- several providers linked, keep showing the one the account currently uses.
create or replace function group_player_avatars(p_group_id uuid)
returns table (player_id uuid, avatar_url text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, pic.url
  from players p
  join auth.users u on u.id = p.auth_user_id
  cross join lateral (
    select ident.url
    from (
      select coalesce(
               nullif(i.identity_data ->> 'avatar_url', ''),
               nullif(i.identity_data ->> 'picture', '')
             ) as url,
             i.last_sign_in_at
      from auth.identities i
      where i.user_id = u.id
        and i.provider in ('google', 'facebook', 'discord')
    ) ident
    where ident.url is not null
    order by
      (ident.url is not distinct from coalesce(
        nullif(u.raw_user_meta_data ->> 'avatar_url', ''),
        nullif(u.raw_user_meta_data ->> 'picture', '')
      )) desc,
      ident.last_sign_in_at desc nulls last
    limit 1
  ) pic
  where p.group_id = p_group_id
    and is_group_member(p_group_id);
$$;

-- ============================================================================
-- ADMIN CLAIM LIST — stop returning the token
-- ============================================================================
-- claim_id was the raw token, which the admin page passed to the browser as a
-- list key. A one-way hash is just as stable and can't be redeemed. CREATE OR
-- REPLACE keeps the existing service_role-only grants.
create or replace function public.admin_list_player_claims()
returns table (
  claim_id        uuid,
  group_id        uuid,
  group_name      text,
  player_id       uuid,
  player_name     text,
  player_linked   boolean,
  created_by_email text,
  created_at      timestamptz,
  expires_at      timestamptz,
  claimed_by_email text,
  claimed_at      timestamptz
)
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    md5(pc.token::text)::uuid  as claim_id,
    pc.group_id,
    g.name                     as group_name,
    pc.player_id,
    p.display_name             as player_name,
    p.auth_user_id is not null as player_linked,
    creator.email              as created_by_email,
    pc.created_at,
    pc.expires_at,
    claimer.email              as claimed_by_email,
    pc.claimed_at
  from player_claims pc
  join groups g  on g.id = pc.group_id
  join players p on p.id = pc.player_id
  left join auth.users creator on creator.id = pc.created_by
  left join auth.users claimer on claimer.id = pc.claimed_by
  order by pc.created_at desc
$$;
