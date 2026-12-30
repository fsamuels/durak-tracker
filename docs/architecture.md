# Architecture

How Durak Tracker is built. For _what_ it does and _why_ (product intent), see
[`durak-tracker-spec.md`](../durak-tracker-spec.md). For current progress, see
[current-status.md](./current-status.md).

## System overview

A mobile-first PWA: a **Next.js (App Router)** frontend talking directly to
**Supabase (Postgres)** for data and auth, hosted on **Vercel** with GitHub
auto-deploy. Authorization lives in the database via **Row Level Security (RLS)**,
so the client can query Supabase directly without a bespoke API layer.

```
Browser (Next.js / React / Tailwind)
   │  Supabase JS client (anon key, user JWT)
   ▼
Supabase Postgres ── RLS policies scope every row to the user's groups
   │
   └─ SECURITY DEFINER helpers + create_group RPC + integrity triggers
```

## Tech stack

| Layer           | Choice                                                                                           | Status       |
| --------------- | ------------------------------------------------------------------------------------------------ | ------------ |
| Frontend        | Next.js (App Router) + TypeScript                                                                | In use       |
| Styling         | Tailwind CSS v4 + aurora theme tokens (`globals.css`)                                            | In use       |
| Database / Auth | Supabase (Postgres 17), RLS                                                                      | In use       |
| Hosting / CI    | Vercel + GitHub auto-deploy                                                                      | In use       |
| Package manager | pnpm                                                                                             | In use       |
| Lint / format   | ESLint (flat config) + Prettier                                                                  | In use       |
| Auth providers  | Supabase Auth — Google, Facebook, Discord (M12)                                                  | In use       |
| PWA             | Web App Manifest + **hand-written service worker** (`next-pwa` dropped — Turbopack-incompatible) | In use (M11) |
| Validation      | Zod                                                                                              | In use       |
| Charts / theme  | Recharts (stats charts), `next-themes` (System / Light / Dark)                                   | In use       |
| Forms           | React Hook Form + Zod                                                                            | In use       |
| Testing (unit)  | Vitest + React Testing Library; CI via GitHub Actions                                            | In use       |
| Testing (e2e)   | Playwright                                                                                       | Planned      |

> Only the "In use" rows are installed today. "Planned" rows are introduced in the
> milestone noted; see [roadmap.md](./roadmap.md).

## Data model (as built)

Defined in [`supabase/migrations/20260616015925_init_schema.sql`](../supabase/migrations/20260616015925_init_schema.sql)
and extended by later migrations (noted below).

Enums: `trump_suit = ('hearts','diamonds','clubs','spades')`;
`game_status = ('in_progress','completed')`.

| Table           | Purpose                         | Key columns / notes                                                                                                                                                                                                  |
| --------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `groups`        | A circle of players             | `name` (non-empty), `timezone` (IANA, default `UTC`), `created_by` → `auth.users`                                                                                                                                    |
| `group_members` | Who belongs to a group          | PK `(group_id, user_id)`; `role ∈ {owner, member}`                                                                                                                                                                   |
| `players`       | Anyone who can appear in a game | `group_id`-scoped; `auth_user_id` null ⇒ guest                                                                                                                                                                       |
| `games`         | One played game                 | `status` (`in_progress`\|`completed`, default `in_progress`); `started_at` (stamped at start), optional `ended_at` (stamped at finish)/`trump_suit`/`deck_count`/`notes`/`metrics` jsonb; `logged_by` → `auth.users` |
| `game_players`  | One row per player per game     | PK `(game_id, player_id)`; `is_durak`/`is_first_out`/`is_last_out`/`is_greg_card`/`is_joey_out`                                                                                                                      |
| `player_claims` | Single-use guest-claim links    | `token` PK; `group_id`, `player_id`, `created_by`; `expires_at` (default now + 7 days); `claimed_by`/`claimed_at` null until redeemed (M10)                                                                          |

`games` also carries a nullable **`deleted_at`** (soft delete; added with edit/delete,
below) — every read that means "real games" filters `deleted_at is null`, and a partial
index `games (group_id, started_at desc) where deleted_at is null` backs history.

**Referential integrity (`ON DELETE`):** `group_id`, `game_id`, and member
`user_id` **cascade**; `players.auth_user_id` **set null** (a deleted user's
player reverts to a guest, preserving history); `game_players.player_id` and
`games.logged_by` **restrict** (protect game history from accidental loss).

**CHECK constraints:** `deck_count > 0`; non-empty `name`/`display_name`;
`ended_at >= started_at`; and on `game_players`, at most one of the three outcome
flags per row (`is_durak::int + is_first_out::int + is_last_out::int <= 1`).

**Indexes:** FK lookup indexes on all child tables; `games (group_id, started_at desc)`
for history; three **partial unique indexes** enforcing _at most one_ durak /
first-out / last-out per game; and (M10) `players_one_account_per_group`, a partial
unique index on `(group_id, auth_user_id) where auth_user_id is not null` so a person
maps to at most one player per group.

## Integrity enforcement: why triggers, not just CHECKs

Two invariants span multiple rows and can't be expressed as a row-level CHECK:

1. **Exactly one durak per game** (partial unique index only guarantees _at most one_).
2. **At least 3 players per game** (heads-up Durak is out of scope; with ≥3 players
   the three outcome roles are always distinct).

These are enforced by **`DEFERRABLE INITIALLY DEFERRED` constraint triggers**
(`game_players_integrity` on `game_players`, `games_integrity` on `games`) that
call `check_game_player_integrity(game_id)` at **COMMIT** — once every row for the
game is in place. App-layer Zod validation enforces the same rules earlier for UX,
and the start/finish RPCs (M8; `log_game` before that) keep a game and its players
in one transaction so the deferred checks fire with every row present (see below).

**Status-aware since M8.** With two-part logging, `check_game_player_integrity`
branches on `games.status`: an **in-progress** game needs only **≥1 player** (its
start roster), while the full **≥3 players / exactly-one-durak** invariants apply
only to **completed** games. Because the games-level trigger fires on the status
update, finishing a game re-runs the full check at COMMIT with every player row
present.

`set_updated_at()` BEFORE-UPDATE triggers maintain `updated_at` on
`groups`, `players`, and `games`.

## Authorization (RLS)

RLS is enabled on all six tables; every policy targets the `authenticated` role
and scopes rows through `group_members`.

- **Helper functions** `is_group_member`, `is_group_owner`, `is_member_of_game`
  are **`SECURITY DEFINER`** with a pinned `search_path`. They run as the owner so
  that evaluating a policy on `group_members` does not recursively trigger
  `group_members`' own RLS. Membership checks are always against `auth.uid()`, so
  they can't be abused to probe other users.
- **Policy summary:** members can read their groups' rows; group **owners** manage
  group settings, roles and removals. Any member can update, finish or discard a
  game in progress; once it is completed, **only its logger** can change it, its
  roster, or soft-delete it.

### Column grants and state rules

Users hold the anon key and their own JWT, so anyone can call PostgREST directly and
skip the server actions. A policy that only checks membership therefore lets a member
write _every_ column of the rows they can see. Defined in
[`20261229120000_harden_write_paths.sql`](../supabase/migrations/20261229120000_harden_write_paths.sql):

- **Column-level grants** say which columns `authenticated` may write. Identity and
  ownership columns can't be changed after insert (`group_id`, `games.logged_by`), or
  can't be written at all (`players.auth_user_id`, `player_claims.expires_at`). Groups, memberships and player links
  are only created by `SECURITY DEFINER` RPCs. `anon` has no write grants at all.
  **A new column a client must write needs its own `GRANT`.**
- **`games_client_update_rules`** (a `BEFORE UPDATE` trigger) covers rules that depend on
  the previous row, which `WITH CHECK` can't see: a completed game can't be reopened, is
  editable only by its logger, and can't change once soft-deleted.
- **`can_edit_game_roster`** applies the same rule to `game_players`, whose policies also
  require each player to belong to the game's group.
- **Player names:** members can rename guests and themselves, not other linked members.
- **Claim links** must match the player's group (composite foreign key), are readable only
  by their creator, and expire when that person leaves the group.
- **Length limits** in `src/lib/validation` are mirrored by `CHECK` constraints.

### Client access & key-exposure model

The browser talks to Supabase's **PostgREST gateway**
(`https://<ref>.supabase.co`), never to Postgres directly — the database password
and connection are unreachable from the client.

**Two keys, two trust levels:**

| Key                             | Secret?                   | Runs                | Grants                                  |
| ------------------------------- | ------------------------- | ------------------- | --------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No — **public by design** | Browser + server    | The low-privilege `anon` role           |
| `SUPABASE_SERVICE_ROLE_KEY`     | **Yes — server only**     | Server only         | Full DB access, **bypasses RLS**        |
| `SUPABASE_DB_PASSWORD`          | Yes                       | CLI/migrations only | Direct Postgres (never used by the app) |

The **`NEXT_PUBLIC_` prefix is the dividing line**: Next.js inlines those vars into
the client bundle (public), while unprefixed vars stay server-only. So the
service_role key must never get that prefix or be used in a Client Component.

```
Browser ──(anon key + user's JWT cookie)──▶ PostgREST gateway
                                                │ query runs as `authenticated`
                                                ▼ with auth.uid() = the user
                                        Postgres + RLS policies
```

The anon key is safe to ship because it is a low-privilege token; the actual access
control is **RLS + the user's session JWT**. This makes **RLS load-bearing** — a
table without RLS or a wrong policy is a public data leak — which is why RLS is
enabled on all six tables and the cross-group isolation is tested. In production,
all four values are Vercel environment variables; only the two `NEXT_PUBLIC_` ones
reach the browser.

**Admin area — the one server-side, RLS-bypassing path.** The `/admin` route is the
first (and currently only) place that uses the service-role key. It powers
account-authority views that span the whole system rather than a single group, so
they can't go through the anon-key + RLS path. Access is gated by `isAdmin` and the
service-role client is built only in server-only data helpers — see
[admin.md](./admin.md) for the full authorization and key-handling model.

### Response headers

[`securityHeaders`](../src/lib/security-headers.ts), applied to every route in
`next.config.ts`, sets a Content-Security-Policy plus anti-framing, `nosniff` and
referrer headers. Loading a script or calling an API on a new origin means adding it
there.

### Why RLS — fit and trade-offs

RLS fits this app: a single Postgres as source of truth, a direct browser→Supabase
pattern (no custom API tier), group isolation cleanly expressible in SQL, and a
small team — authorization lives in exactly one place. Policies are arbitrary SQL
booleans (relationship-, role-, or attribute-based), not merely per-user; ours are
**relationship-based** ("are you a member of this row's group?" via `group_members`).

Trade-offs to keep in mind: policies run on every query, so complex ones cost
performance (mitigated by the `SECURITY DEFINER` helpers and indexes above); they
are harder to reason about and need explicit tests; they only protect Postgres (a
future search index, cache, or analytics store would need its own authorization);
and the service_role key bypasses them entirely. If authorization ever outgrows what
SQL expresses comfortably, the escalation path is an app-tier check or a dedicated
authz service (e.g. OPA, or a Zanzibar-style ReBAC system) layered on top.

### Onboarding RPC — `create_group(name, timezone, display_name)`

A `players`/membership row must exist for RLS to grant access, but a brand-new user
can't insert their own owner row under RLS before they're a member — a
chicken-and-egg. `create_group` is a **`SECURITY DEFINER`** function that atomically
creates the group, the caller's `owner` membership, and the caller's linked
`players` row, then returns the group. This is the single entry point for onboarding.

### Logging a game — `log_game(group_id, participants, started_at, …)`

Defined in [`supabase/migrations/20260616060126_log_game.sql`](../supabase/migrations/20260616060126_log_game.sql).
A game and all of its `game_players` must be inserted **in one transaction** so the
deferred integrity triggers (≥3 players, exactly one durak) validate at COMMIT with
every row present. Over PostgREST, two separate `.insert()` calls are two
transactions — the first would commit a player-less game and be rejected — so logging
goes through this RPC, taking the participants as a JSON array. Unlike `create_group`,
it is **`SECURITY INVOKER`**: it runs as the caller so RLS still gates every insert,
and `logged_by` is set from `auth.uid()` inside the function rather than trusted from
the client. The client (M4) builds forms with React Hook Form + Zod and re-validates
the same invariants in the server action before calling the RPC.

### Two-part logging — `start_game` / `finish_game` (M8)

Defined in [`supabase/migrations/20260616140000_two_part_logging.sql`](../supabase/migrations/20260616140000_two_part_logging.sql).
M8 **replaces** the one-shot `log_game` UI with a two-step flow (`log_game` itself
is left in the DB but unused):

- **`start_game(group_id, participants, trump?, deck?, notes?)`** inserts a game
  with `status = 'in_progress'`, stamps `started_at`, and inserts the starting
  roster (≥1 player, no outcomes yet).
- **`finish_game(game_id, participants, trump?, deck?, notes?)`** is the
  authoritative finish: it stamps `ended_at`, flips status to `completed`, and
  reconciles `game_players` for the final roster — upserts outcomes onto existing
  rows, inserts latecomers, and deletes anyone no longer present — then the deferred
  trigger validates the completed-game invariants at COMMIT.

Both are **`SECURITY INVOKER`**, mirroring `log_game`, and `logged_by` is set from
`auth.uid()` inside `start_game` (never trusted from the client). `finish_game` does
**not** require the caller to be the original `logged_by`, so any group member can
finish a game someone else started, matching the `InProgressGames` UI which offers the **Finish →** CTA to
the whole group. (`edit_completed_game` and the soft-delete path are different: they
keep an explicit `logged_by`-only restriction, since editing/deleting a _completed_
game's history is still restricted to whoever logged it.) Each RPC does its multi-row
work in a single transaction so the deferred checks see every row. The start and finish
flows have **no time fields** — `started_at` and `ended_at` are stamped server-side;
they can be corrected afterwards from the edit screen (see
[Edit and delete](#edit-and-delete-completed-games)). A standalone "add players to an
in-progress game" RPC was folded into `finish_game`'s reconciliation; the sibling
**`update_game`** (migration `20260617130000_update_game.sql`) applies the same
reconciliation and detail edits while leaving the game `in_progress`, so the finish
page can save mid-play corrections repeatedly.

### Edit and delete completed games

Defined in [`supabase/migrations/20260617140000_edit_delete_games.sql`](../supabase/migrations/20260617140000_edit_delete_games.sql)
(and refined by `20260630000000_fix_games_update_finish_check.sql`). A completed game
can be corrected or removed by **whoever logged it** (`logged_by`):

- **`edit_completed_game(game_id, participants, started_at, ended_at, trump?, deck?, notes?)`**
  — `SECURITY INVOKER`. Updates the game's timestamps and details and reconciles the
  roster in one transaction (so the deferred integrity trigger validates the final
  state at COMMIT). Its `WHERE` clause restricts it to completed, non-deleted games
  with `logged_by = auth.uid()`. This is the screen at `/games/[id]/edit`; times are
  entered in the group's timezone and converted to UTC in the server action.
- **Soft delete.** `deleted_at` is set directly with an `update` by the
  delete server action. Only the logger can do it, only on a completed game, enforced by
  the [`games_client_update_rules` trigger](#column-grants-and-state-rules). Soft-deleted games
  disappear from history, detail, and the stats RPCs (`group_stats`, `player_stats`,
  `head_to_head`), but the row is kept as an audit trail. **Known gap:** `group_roster`
  (picker ranking and the Players-page games count) does not yet filter
  `deleted_at`, so it still counts soft-deleted games — tracked in the roadmap.
- **Why `games_update` no longer checks `logged_by`:** it originally did, which silently
  limited `finish_game` to whoever started the game even though the UI offers **Finish →**
  to every member. The policy now checks membership only; the logger-only rules above are
  enforced by the [trigger](#column-grants-and-state-rules), which can see the old row.

### Account claiming — `create_player_claim` / `claim_details` / `claim_player` (M10)

Defined in [`supabase/migrations/20260616170000_player_claims.sql`](../supabase/migrations/20260616170000_player_claims.sql).
A member mints a single-use, 7-day link for a **guest** player; the real person opens
`/claim/[token]`, signs in, and redeems it, which links their account to that player
**and** makes them a group member:

- `create_player_claim(player_id)` — `SECURITY INVOKER`; RLS confirms the caller can see
  the player, and the player must still be a guest.
- `claim_details(token)` — `SECURITY DEFINER`, read-only, also granted to `anon`: returns a
  coarse status (`valid` / `expired` / `claimed` / `not_found`) plus group and player
  names so the landing page can render for signed-out visitors.
- `claim_player(token)` — `SECURITY DEFINER` (the claimer isn't a member yet, so it must
  write `group_members` and `players` past RLS). Locks the claim row, validates
  unused / unexpired / still-a-guest / caller has no player in the group, then links,
  joins, and stamps the link used, all in one transaction. `admin_add_user_to_group`
  (below) is the operator-side, non-consent variant.

Not built: manual revocation of an unused link (see the roadmap's open questions).

### Active group — `most_played_group()` (M7)

Defined in [`supabase/migrations/20260616130000_most_played_group.sql`](../supabase/migrations/20260616130000_most_played_group.sql).
`SECURITY INVOKER`: counts the caller's `game_players` (via `players.auth_user_id =
auth.uid()`) per group, tie-breaking on earliest-created, over a `LEFT JOIN` of every
member group. `getCurrentGroup()` resolves the active group as the `durak_group_id`
cookie if valid, else this RPC, else the earliest-created group.

### Roster ranking — `group_roster(group_id)` (M9)

Defined in [`supabase/migrations/20260616160000_group_roster.sql`](../supabase/migrations/20260616160000_group_roster.sql).
The start/finish player pickers (M8) list the group's roster; with a dozen+ players
they rank by **completed games played** (desc, then name) so frequent players surface
first. `group_roster` is a **`SECURITY INVOKER`** SQL function (like `group_stats` /
`most_played_group`) returning `(id, display_name, games_played)`; a LEFT JOIN keeps
guests and never-played members in the list with `games_played = 0`. Name search over
this list is **client-side** filtering once the ranked roster is loaded — no extra round
trip — and selected players stay visible while filtering. "Start again" pre-fills the
start form from a prior game's roster (`/games/new?from=<id>`); on-the-fly guest add in
both flows reuses `addPlayerAction`.

### Profile pictures — `group_player_avatars(group_id)`

Defined in [`supabase/migrations/20260620000000_group_player_avatars.sql`](../supabase/migrations/20260620000000_group_player_avatars.sql).
Authenticated players' profile pictures are shown next to their names (the players
list, the home "most durak" card, and across the group-stats page). The pictures come
from each linked user's `auth.identities.identity_data` as `avatar_url` (some providers use
`picture`). `auth.users.raw_user_meta_data` holds a copy, but users can edit it
themselves, so it is only used to pick between several linked providers.

The `auth` schema isn't readable by the `authenticated` role, so unlike the other group
RPCs this one is **`SECURITY DEFINER`**. It stays safe by (a) gating on
`is_group_member(p_group_id)` in the `WHERE` clause — matching the RLS on `players`,
so a non-member gets no rows — and (b) returning **only** a `(player_id, avatar_url)`
pair, never emails or other identity data. It's `STABLE`. The
[`getGroupAvatars`](../src/lib/data/avatars.ts) helper calls it and returns a
`Map<player_id, url>`; guests and members without a picture are simply absent, and the
[`Avatar`](../src/components/avatar.tsx) component falls back to initials. The admin
accounts list reads pictures straight from the Auth Admin API's `identity_data` (it
already runs service-role), reusing the same `pickAvatarUrl` extractor.

Avatars render as a plain `<img>` (not `next/image`): the picture hosts are arbitrary
per-provider domains, so `<img>` with `referrerPolicy="no-referrer"` (which Google's
`lh3.googleusercontent.com` needs to avoid a 403) avoids per-domain `remotePatterns`
config. They're intentionally **not** shown on the home "last durak" (🤡) card or on
the game-history rows, to keep those surfaces uncluttered.

### Admin accounts — `admin_list_external_accounts()`

Defined in [`supabase/migrations/20260620000001_admin_list_users.sql`](../supabase/migrations/20260620000001_admin_list_users.sql).
Lists every external (OAuth) identity in the system for the `/admin` accounts view.
This function exists because the Supabase GoTrue Auth Admin API
(`auth.admin.listUsers`) returns HTTP 500 `unexpected_failure` on this project
configuration — GoTrue fails its own internal SQL query — so the function queries
`auth.users ⋈ auth.identities` directly.

Like `group_player_avatars`, it is **`SECURITY DEFINER`** (the `authenticated` role
can't read `auth.users`), but with a stricter grant: **only the service-role client
can call it**, unlike `group_player_avatars` which is also reachable by the
`authenticated` role for regular members. The function itself applies no `WHERE`
filter (it returns all identities for the three supported providers); access control
is the service-role key gate plus the `isAdmin` check in the page. It is `STABLE` and
returns rows already ordered by `last_sign_in_at DESC NULLS LAST`, so no post-query
sort is needed.

> **Grant pitfall (fixed in `20260709000001_admin_fn_service_role_only.sql`):**
> Supabase's default privileges grant `EXECUTE` on every new `public` function to
> `anon`, `authenticated`, and `service_role` **directly**, so a
> `REVOKE ALL … FROM PUBLIC` (which the original admin-function migrations relied on)
> removes only the redundant `PUBLIC` grant and leaves the function callable by any
> client over PostgREST RPC. All admin functions now also carry
> `REVOKE EXECUTE … FROM anon, authenticated`; any future service-role-only function
> needs the same pair of revokes.

### About page totals — `get_app_stats()`

Defined in [`supabase/migrations/20261013120000_app_stats.sql`](../supabase/migrations/20261013120000_app_stats.sql).
Returns one row of app-wide aggregates for the `/about` page: groups, accounts
(`auth.users`), players and guests, completed non-deleted games, seats (player
appearances), total play time, per-trump-suit game counts, the largest table, and
the first game's start time.

It is **`SECURITY DEFINER`** because the totals span every group, which RLS hides.
Unlike `admin_system_stats`, it is granted to **`authenticated`** (not just
`service_role`), so it returns **counts only** — no group or player names and no
user identity (`admin_system_stats`' `top_group_name` is deliberately left out). It
carries the explicit `REVOKE … FROM public, anon, authenticated` before the
`authenticated` grant, per the grant pitfall above. The page loads it through
[`getAppStats`](../src/lib/data/app-stats.ts), which returns `null` on any error,
so the page still renders before the migration is applied.

The rest of the About page — commit, build time, codebase stats, test coverage —
is computed at build time by [`collectBuildInfo`](../src/lib/collect-build-info.ts),
called from `next.config.ts` and inlined as `process.env.BUILD_INFO`; the page
never reads git or the filesystem at runtime. See [D-1](decisions.md) for how
coverage is measured.

### Admin: other service-role-only functions

`admin_list_player_claims()` (`20260629000001_admin_list_player_claims.sql`) and
`admin_system_stats()` (`20260701000000_admin_system_stats.sql`) follow the same
`SECURITY DEFINER` + service-role-only pattern as `admin_list_external_accounts`; they
back the claim-links list and the system overview on `/admin` (see [admin.md](./admin.md)).

### Admin: add account to group — `admin_add_user_to_group(user_id, group_id, display_name, player_id)`

Defined in [`supabase/migrations/20260709000000_admin_add_user_to_group.sql`](../supabase/migrations/20260709000000_admin_add_user_to_group.sql).
Operator-only counterpart to `claim_player`: puts an existing auth account into a
group directly, without the consent/link-redemption step. It writes the same
atomic pair the claim flow does — a `group_members` row (idempotent) plus a
`players` row with `auth_user_id` set — either **linking one of the group's guest
players** (`player_id` given; same still-a-guest checks as `claim_player`) or
**creating a fresh player** with the given display name. The
`players_one_account_per_group` rule is enforced with a readable error.

It is **`SECURITY DEFINER`** (writes past RLS on behalf of no group member) and
granted to **`service_role` only** (including the anon/authenticated revokes above).
It is deliberately **not** exposed to `authenticated`: a member-facing "add any
user" would let any group probe the system-wide account list. The sole caller is
the `/admin` server action ([`addUserToGroupAction`](../src/app/admin/actions.ts)),
which re-checks `isAdmin` — server actions are public HTTP endpoints, so the page
gate alone isn't enough.

### Discard a game — `discard_game(game_id)` (M11)

Defined in [`supabase/migrations/20260617120000_discard_game.sql`](../supabase/migrations/20260617120000_discard_game.sql).
A started-but-unfinished game can be abandoned from the finish page. `discard_game`
is **`SECURITY INVOKER`** and deletes the game row (its `game_players` cascade via the
FK). RLS still gates the delete through a new **`games_delete`** policy scoped to
group members **and `status = 'in_progress'`** — so only in-progress games are
hard-deleted; a **completed** game is instead soft-deleted by its logger (see
[Edit and delete](#edit-and-delete-completed-games)). The status guard is enforced both
in the policy and in the function body.

### Stats v2 — time windows, head-to-head, recent form

Defined in [`supabase/migrations/20260620120000_stats_improvements.sql`](../supabase/migrations/20260620120000_stats_improvements.sql).
Extends the M6 stats surface (all still **`SECURITY INVOKER`** + `STABLE`, so RLS keeps
scoping every row):

- **`p_window` time buckets.** `group_stats(group_id, window)` and
  `player_stats(group_id, player_id, window)` accept `all` (default) / `week` / `month`
  / `year`. The cutoff is `date_trunc(period, now() at time zone tz) at time zone tz`
  using the **group's** timezone, so a bucket edge lands on local midnight regardless of
  viewer location (the [Metrics](#metrics) rule). Adding a defaulted arg makes a
  named-arg call ambiguous against the old overload, so the migration **drops** the
  prior `group_stats(uuid)` / `player_stats(uuid, uuid)` signatures before recreating.
  The window scopes `player_stats`' headline counts only — streaks and `recent_form`
  are computed over the all-time sequence.
- **`group_stats` additions:** `longest_game_seconds` / `shortest_game_seconds` (over
  games with both timestamps), and `biggest_rivalry` — the player pair (unordered, via a
  self-join with `b.player_id > a.player_id`) sharing the most completed games, with each
  side's durak count.
- **`player_stats.recent_form`:** the last 10 results, most-recent first, each tagged
  `durak` / `first_out` / `last_out` / `middle`.
- **`head_to_head(group_id, player_id)`:** for every opponent the player has shared a
  completed game with, the games together plus each side's durak count, ordered by games
  together. Powers the per-opponent list on the player page.

The `group_stats` `players` array is still ordered by **raw durak count** (the home page
depends on that). The group leaderboard re-sorts a copy by durak _rate_ client-side and
derives the lowest-rate "champion" (`durakChampion`, min 3 games) in
[`src/lib/validation/stats.ts`](../src/lib/validation/stats.ts).

### The Greg card — `game_players.is_greg_card`

Defined in [`supabase/migrations/20261230220000_greg_card.sql`](../supabase/migrations/20261230220000_greg_card.sql).
Records who drew the last card of the deck (the face-up trump). It is optional, at
most one per game (partial unique index), and **not** an outcome: its holder may also
be the durak, first out or last out, so it stays outside the one-role CHECK.
`update_game`, `finish_game` and `edit_completed_game` read `is_greg_card` from each
participant. All three now clear every flag on the game's rows before upserting,
because the partial unique indexes are checked row by row and moving a role between
players could otherwise fail with a duplicate key.

`group_stats` / `player_stats` return `greg_card_count`, `greg_tracked_games` and
`greg_durak_count`. **Tracked** games (someone was recorded as holding the card) are
the denominator for rates, so games logged without it don't dilute them.

### Joey out — `game_players.is_joey_out`

Defined in [`supabase/migrations/20261230220100_joey_out.sql`](../supabase/migrations/20261230220100_joey_out.sql).
A house rule: a player who uses up their last cards defending is out immediately.
It records _how_ someone went out, so it accompanies first/last out, any number of
players can have it, and a CHECK keeps it off the durak.

An unmarked row can't say whether nobody did it or nobody was recording, so
`games.joey_out_tracked` does. Existing games are `false`; `finish_game` sets it when
the participants carry the `is_joey_out` key, so a game finished by an app version
without the feature stays untracked. Editing never changes the flag. The stats RPCs
count a game as tracked (`joey_tracked_games`, the rate denominator) if the flag is set
**or** the game has a Joey out, so adding one to an older game counts it and removing
it again uncounts it. `recent_form` entries carry `joey_out`.

## PWA & app shell (M11)

The app is installable and loads its static shell offline:

- **Manifest** via `app/manifest.ts` (standalone, dark theme, portrait, plus
  `id`/`scope` to pin app identity for Chrome). **Icons** are static files: a designed
  "Fool & Fan" brand mark — a friendly jester (durak = fool) in front of a two-card fan
  (`public/icon.svg`, source of truth; the exploration that led to it lives in
  `design/icon-options/`) — pre-rendered to PNGs in `public/icons/` (192 / 512 / 1024
  `any`, 192 / 512 `maskable` with the art pulled in to 0.92× for the safe zone,
  apple-touch-icon) and `src/app/favicon.ico`. The same SVG is the header logo in
  `app/layout.tsx`. Static files keep installability independent of runtime image
  generation. (The original M11 icons were `next/og` `ImageResponse` routes rendering
  the 🃏 Twemoji joker, replaced by a card-fan/spade mark, replaced in turn by the
  jester, in non-milestone icon passes after M11.)
- **PWA assets must stay outside the auth middleware.** The browser fetches
  `manifest.webmanifest` **without cookies** (credential-less per spec), so if the
  middleware's auth redirect catches it, Chrome receives the login page instead of
  JSON, deems the app uninstallable, and `beforeinstallprompt` never fires — even for
  signed-in users (a redirect on `sw.js` likewise kills service-worker registration).
  These paths are excluded twice on purpose: in the `src/proxy.ts` matcher (so the
  middleware never runs for them) and in `PUBLIC_PATHS`
  (`src/lib/supabase/middleware.ts`) as defense-in-depth, with both guarded by
  `src/lib/supabase/middleware.test.ts`.
- **Service worker** is **hand-written** (`public/sw.js`, registered by
  `src/components/service-worker.tsx`): cache-first for Next static assets / icons so
  the shell loads offline; old cache versions are pruned on `activate`. `next-pwa` was
  evaluated and rejected — it injects a webpack config, but Next 16 defaults to
  Turbopack and errors on it.
- **Install prompt** (`src/components/install-prompt.tsx`) uses `useSyncExternalStore`
  to subscribe to the `beforeinstallprompt` event (Chrome/Edge only). A tiny inline
  script in `layout.tsx` captures the event before React hydrates to avoid a race
  condition. On iOS Safari (where `beforeinstallprompt` never fires), a fallback banner
  shows manual Share → Add to Home Screen instructions; dismissal is persisted in
  `localStorage` (Android's "Not now" is intentionally session-only — see below).
- **Manual "Install app" fallback** (`src/components/nav-menu.tsx`) — Chrome's own
  engagement heuristics decide whether/when the automatic `beforeinstallprompt` banner
  shows, and dismissing that banner (`InstallPrompt`'s "Not now") only sets local
  React state, not `localStorage`, so it reappears on the next load rather than being
  suppressed forever. To give a way to install on demand regardless of those
  heuristics, `install-prompt.tsx` exports the captured event (`useInstallPromptEvent`)
  and the install trigger (`triggerInstall`) so `NavMenu` can render an "Install app"
  item near the bottom of the hamburger menu whenever a `beforeinstallprompt` event
  has been captured this page load — including after the banner's own dismissal,
  since that doesn't clear the underlying captured event, only the banner's
  visibility.
- **Layout shell:** a sticky header (`NavMenu`) + fixed bottom tab bar (`BottomNav`)
  render for signed-in users in the root layout. `viewport-fit=cover` plus
  `env(safe-area-inset-*)` padding keep content clear of the notch in the installed
  PWA (the status bar is `black-translucent`). Brand surfaces are unified on the
  `.app-bg` gradient (now on `<body>`) and the frosted `.card-surface` token.
- **UI primitives:** page chrome and repeated controls come from two shared modules
  rather than per-page Tailwind strings. [`src/lib/ui.ts`](../src/lib/ui.ts) holds the
  class tokens (`buttonClass(variant, size)` with `primary`/`solid`/`outline`/`danger`,
  `inputClass`/`textareaClass`/`compactSelectClass`, `cardClass`, `linkClass`/
  `mutedLinkClass`, `badgeClass(tone)`, `segmentClass`, `selectedFillClass`), for
  places that style a native element directly (a `<Link>` as a button, a
  react-hook-form `register`ed input). [`src/components/ui.tsx`](../src/components/ui.tsx)
  wraps the structural pieces: `PageShell`, `PageHeader` (title, description, optional
  `← back` link), `Section`, `EmptyState`, `FormMessage` (error `alert` / success
  `status`), `Badge`, `StatTile`, `HighlightCard` and `Field`. Every form field uses
  16px text, because iOS Safari zooms the page on focus when a field's font is smaller.
  New screens should build on these instead of re-typing the classes.
- **Loading states:** each signed-in route has a `loading.tsx` skeleton built from
  [`src/components/skeleton.tsx`](../src/components/skeleton.tsx), mirroring that
  page's layout. The home page lives in a `(home)` route group so its skeleton
  doesn't become the fallback for every other route under `src/app/`. A new
  dynamic page should ship with its own `loading.tsx`.

## Metrics

All metrics are **computed from stored data, not cached**, unless performance later
demands materialization. Metric _definitions_ live in the
[spec](../durak-tracker-spec.md#metrics); the computation rules are:

- **Time-span buckets** (week/month/year) are evaluated over `games.started_at` in
  the **owning group's `timezone`**, so "Most Durak this week" is deterministic
  regardless of viewer location.
- **Null handling:** metrics over optional fields exclude null rows (trump frequency
  ignores null `trump_suit`; average duration needs both `started_at` and `ended_at`).
- **Streaks** are computed over a player's **participated games only**, ordered by
  `started_at`; sitting out neither extends nor breaks a streak.
- **Cross-group** aggregation works only for **registered** players (joined across
  groups via `auth_user_id`); guests are group-local until claimed.

## Local dev & database workflow

This machine has **no Docker**, so the local Supabase stack / `db reset` is not used.

- **Schema migrations** → `supabase db push --remote` (CLI linked to the remote project;
  auth token in the CLI keychain via `supabase login`). Migrations live in
  `supabase/migrations/`.
- **Seed / ad-hoc SQL** → there is no generic remote-SQL CLI command, so use `psql`
  (from `brew install libpq`) over the **IPv4 session pooler**:
  `aws-1-us-east-2.pooler.supabase.com:5432`, user `postgres.<project-ref>`, db
  `postgres`. Pass the password via `PGPASSWORD` from `.env.local` (avoids
  URL-encoding). The direct `db.<ref>.supabase.co` host is IPv6-only.
- `supabase/seed.sql` is wrapped in one `begin; … commit;` so the deferred integrity
  triggers validate at COMMIT, after each game has its players.
- **Typed client** → after a schema change, regenerate the committed types with
  `supabase gen types --lang typescript --remote > src/lib/supabase/database.types.ts` so
  `supabase.from(...)`/`.rpc(...)` stay type-safe.

## Key decisions (summary)

- **Direct client→Supabase + RLS** instead of a custom API tier — less code, auth
  enforced in one place.
- **Group-scoped `players`** (not global) — simpler per-group data; cross-group
  identity is reconstructed via `auth_user_id`.
- **SECURITY DEFINER helpers** to avoid recursive RLS evaluation.
- **Deferred constraint triggers** for multi-row invariants (one durak, ≥3 players).
- **`create_group` / `log_game` RPCs** (later `start_game` / `finish_game` / `update_game` / `edit_completed_game`) for multi-row atomic writes — break the
  onboarding RLS chicken-and-egg, and keep a game + its players in one transaction.
- **`groups.timezone`** for deterministic time-bucketed stats.
- **Computed-not-stored metrics** until proven to need caching.
