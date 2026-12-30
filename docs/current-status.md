# Current Status

Living snapshot of what's built. Last updated: 2026-12-29.

- **Live app:** https://durak-tracker.vercel.app
- **Repo:** https://github.com/fsamuels/durak-tracker
- **Current milestone:** M12 — account management + OAuth expansion shipped; next up is
  M13 — Iterate. (The roadmap was re-sequenced from a real-usage planning pass: M7
  home revamp, M8 two-part logging, M9 start-from-existing, M10 account claiming, M11
  PWA + mobile UX, M12 account management + OAuth; Iterate is M13+. See [roadmap.md](./roadmap.md).)

> **Milestone convention:** a milestone's PR carries the docs that mark it
> **complete (✅)**. Any outstanding manual review/testing is done **before that PR
> merges**, so the docs land already reflecting completion — the moment it hits
> `main`, the milestone reads as done. Anything still outstanding other than manual
> testing must be **explicitly deferred** to a future milestone/feature — no
> implied-partial TODOs.

## Recently shipped (non-milestone)

Nothing is currently in flight; these are the latest non-milestone changes. Older
milestone and non-milestone entries follow under [Done](#done).

### Joey out ✅ (non-milestone)

House rule: out by using up your last cards on a defence.

- **Entry:** a per-player toggle on Finish and Edit, any number per game, disabled
  for the durak.
- **Display and stats:** history, game detail, group leader, per-player count and
  rate, and a "J" marker in recent form. Rates count only games finished since this
  shipped (or older ones edited to add a Joey out).
- **Deploy:** `20261230220100_joey_out.sql` applied to production 2026-12-30.
- **Verified:** same method as below.

### Greg card tracking ✅ (non-milestone)

Records who picked up the last card of the deck (the face-up trump).

- **Entry:** a "Greg card" toggle on each player row on **Finish** and **Edit**,
  independent of the outcome toggle. Optional; one holder per game.
- **Display:** game history rows and game detail.
- **Stats:** most Greg cards and "holder was durak" on group stats, per-player
  count/rate in the leaderboard, and two tiles on the player page. Rates count only
  games where the card was recorded.
- **Also fixed:** moving durak / first out / last out to another player on an edit
  or save could fail with a duplicate-key error.
- **Deploy:** `20261230220000_greg_card.sql` applied to production 2026-12-30 and
  types regenerated.
- **Verified:** all migrations replayed on a throwaway Postgres with a stubbed `auth`
  schema, calling the RPCs as `authenticated` under RLS.

### Joey out ✅ (non-milestone)

House rule: out by using up your last cards on a defence.

- **Entry:** a per-player toggle on Finish and Edit, any number per game, disabled
  for the durak.
- **Display and stats:** history, game detail, group leader, per-player count and
  rate, and a "J" marker in recent form. Rates count only games finished since this
  shipped (or older ones edited to add a Joey out).
- **Deploy:** `20261230220100_joey_out.sql` applied to production 2026-12-30.
- **Verified:** same method as below.

### Greg card tracking ✅ (non-milestone)

Records who picked up the last card of the deck (the face-up trump).

- **Entry:** a "Greg card" toggle on each player row on **Finish** and **Edit**,
  independent of the outcome toggle. Optional; one holder per game.
- **Display:** game history rows and game detail.
- **Stats:** most Greg cards and "holder was durak" on group stats, per-player
  count/rate in the leaderboard, and two tiles on the player page. Rates count only
  games where the card was recorded.
- **Also fixed:** moving durak / first out / last out to another player on an edit
  or save could fail with a duplicate-key error.
- **Deploy:** `20261230220000_greg_card.sql` applied to production 2026-12-30 and
  types regenerated.
- **Verified:** all migrations replayed on a throwaway Postgres with a stubbed `auth`
  schema, calling the RPCs as `authenticated` under RLS.

### Loading skeletons + pending nav tab ✅ (non-milestone)

Every signed-in page is a dynamic server component, so after a tap the old page
used to sit unchanged, with no feedback, until the new page's data arrived. Now:

- **Skeletons.** Home, Games, Game detail, Start / Finish / Edit game, Stats,
  Player stats, Players, Manage group and Account each have a `loading.tsx`. Next
  shows it immediately while the page streams. The placeholders are built from
  [`skeleton.tsx`](../src/components/skeleton.tsx) and mirror each page's real
  layout (same column, card radii and spacing), so nothing jumps when content
  arrives. The three game forms share `GameFormSkeleton`. The pulse is
  `motion-safe`, and each skeleton announces "Loading…" once via `role="status"`
  under `aria-busy`.
- **Home moved into a `(home)` route group** (`src/app/(home)/page.tsx`; the URL is
  still `/`). A `loading.tsx` at `src/app/` would also have wrapped login,
  onboarding, claim, legal and about pages with the dashboard skeleton.
- **Pending tab.** A tapped bottom-nav tab takes its own aurora color and breathes
  (`.nav-tab-pending`) until the navigation commits and `.nav-tab-active` takes
  over. This uses Next's `useLinkStatus` inside each tab's `<Link>`, and stays
  static under reduced motion.

Tests: `skeleton.test.tsx` (busy/status semantics, motion-safe pulse, radius
default) and two `BottomNav` cases for the pending state.

### One-tap outcomes on Finish / Edit ✅ (non-milestone)

On Finish and Edit game, each player's result was a native `<select>`
(— / Durak / First out / Last out): two taps and a system picker per player, on the
most-used screen. Each row now shows a three-button
[`OutcomeToggle`](../src/components/outcome-toggle.tsx) (**Durak 🃏 · 1st out · Last
out**) under the player's name. Active buttons use that outcome's badge tone.

- **Roles move, they don't duplicate.** Tapping Durak on Sam while Alex holds it
  moves it to Sam. Tapping a player's active role clears it to "no outcome". This
  logic is the pure `assignOutcome` helper in
  [`validation/game.ts`](../src/lib/validation/game.ts), so "two duraks" or "two
  first outs" can no longer be entered. `outcomeCountError` and the DB triggers
  still guard the ≥3-player / exactly-one-durak rules at finish.
- The outcome value stays a registered (hidden) react-hook-form field, so the
  payload, schemas and server actions are unchanged.

Tests: `assignOutcome` cases in `validation/game.test.ts`, an `OutcomeToggle`
component test, and a `FinishGameForm` test that taps through
move / clear / finish and checks the submitted participants.

### UI consistency pass ✅ (non-milestone)

A review of every route, admin included, turned up drift in hand-typed Tailwind
strings: three input styles (one at 14px, which makes iOS zoom on focus), five
button treatments, two segmented-control looks, mixed `green-600`/`emerald-600`
success text, red errors with no dark variant, empty states in two radii and
three paddings, and stat tiles in three layouts (full findings in [ui-review.md](./ui-review.md)). These now come from shared
primitives ([architecture → UI primitives](./architecture.md)), and every page is
migrated onto them. Other changes made along the way:

- Finish and Edit game gained the `← back` link that Game detail and Player stats
  already had. Outcome rows on Finish/Edit now show the player's avatar.
- The display-name forms (Account, Manage group) use the same input and button row
  as Add player, instead of a smaller pill.
- The theme picker uses the same segmented control as the stats/history period
  filters, with `aria-pressed`. "Past month" no longer wraps.
- The violet "Explore other player selection ideas" banner on Start/Finish became a
  muted link below the form (`SelectorDemoLink`), so the primary CTA stays at the
  top. The demo page has a back link.
- Account sign-in methods show a connected/not-connected caption with real buttons
  in place of underlined text, and Sign out is a full-width outline button.
- Stats cards (last durak, most durak, champion, rivalry) share one `HighlightCard`
  layout across Home and Group stats. Admin/About tiles share `StatTile`.
- The header menu closes on Escape. Fields and buttons have a visible
  keyboard-focus ring.
- Game notes keep their line breaks on the detail page.

Tests: `src/lib/ui.test.ts` (token invariants: 16px fields, focus/disabled states
on every button variant, badge shape), `src/components/ui.test.tsx` (primitive
semantics: h1/h2 levels, alert vs status roles, `Field` labeling), and a NavMenu
Escape-to-close case.

### Prominent active bottom-nav tab ✅ (non-milestone)

The active `BottomNav` tab was black vs. grey; it now uses color and a glow drawn
from the aurora gradient. Each tab owns a stop (Home teal, Games blue, Stats violet,
Players pink) passed as `--tab-color`; the `.nav-tab-active` class in
[globals.css](../src/app/globals.css) adds a tinted label, a soft icon/label glow, and
a glowing bar on the tab's top edge. Inactive tabs are unchanged.

### Chip-grid player selector + prominent "Play again" ✅ (non-milestone)

Picked a direction from the selector exploration and wired it into the live flows.

- **Chip grid is now the live selector** in the Start (`/games/new`), Finish
  (`/games/[id]/finish`), and Edit (`/games/[id]/edit`) forms. The whole roster
  renders as toggle chips (avatar + name + ×/+) in one flex-wrap grid; a search
  box filters the visible chips and selected chips sort first. Extracted as a
  shared, controlled client component `src/components/player-chip-grid.tsx`
  (`PlayerChipGrid`), reused by all three forms — its look mirrors the demo's
  "Chip grid" variant. Finish/Edit keep a "result" list below the grid where each
  selected player gets their outcome `<select>`. The three server pages now fetch
  avatars via `getGroupAvatars` and pass `avatar_url` per player (guests fall back
  to initials).
- **Old search-to-add selector preserved as a demo variant** — the previous
  "selected list + search reveals roster matches with + Add" pattern moved into
  the `/games/selector-demo` playground as a fourth variant ("Search-to-add"), so
  the mockup route now compares four patterns and defaults to "Chip grid".
- **"Play again" is now a prominent button on game cards** — in
  `src/components/game-list.tsx` (home recent-games grid **and** `/games` history)
  the small grey text link became a full-width `btn-brand` pill, matching "Start a
  game" and the detail page's Play again CTA. The game duration moved into the
  trump/deck meta line so it stays visible.
- **Files:** `src/components/player-chip-grid.tsx` (new, + test),
  `src/app/games/new/{page.tsx,start-game-form.tsx}`,
  `src/app/games/[id]/finish/{page.tsx,finish-game-form.tsx}`,
  `src/app/games/[id]/edit/{page.tsx,edit-game-form.tsx}`,
  `src/components/game-list.tsx` (+ test),
  `src/app/games/selector-demo/{page.tsx,selector-demo.tsx}`.

### Single game detail page ✅ (non-milestone)

Added a dedicated detail page at `/games/[id]` for every completed game.

- **Entry points** — every game card on the home page and the game history page is now
  a tappable link to the detail page (absolute-cover link pattern; "Play again" and "Edit"
  remain functional via `relative z-10`).
- **Detail page** — shows start time, end time, duration, trump suit, deck count, notes,
  and "logged by". Each player is listed with their outcome badge (Durak, First out, Last
  out) and links directly to their stats page (`/stats/players/[id]`). Edit and Play again
  actions appear at the bottom.
- **Data layer** — new `getGameDetail` / `GameDetail` export in `src/lib/data/games.ts`
  queries the full game row including `notes` and `player_id` (needed for the stats links),
  with a secondary query to resolve the logger's display name.
- **Files:** `src/app/games/[id]/page.tsx` (new), `src/components/game-list.tsx` (cover
  link + `z-10` on action row), `src/lib/data/games.ts` (`getGameDetail`).

### Player-selection redesign — exploration ✅ (non-milestone)

Evaluating a faster player picker for the start / edit / finish flows (branch
`player-selection-improvements`). Real-usage feedback: the M9 search-to-add picker is
great for the long tail but slower than the old click-the-whole-list for the dozen
**regulars** a group actually plays with. We want a hybrid that keeps both.

- **Throwaway demo route** — `/games/selector-demo` (auth-gated like the rest of
  `/games`) renders three candidate patterns on the **group's real roster** (ranked by
  games-played, with avatars — via the same `getGroupRoster` + `getGroupAvatars` the
  start/finish pages use): **Regulars + Search** (top players as one-tap chips, search
  reaches the tail), **Filter-in-place** (full tappable list the old way, search narrows
  it), and **Chip grid** (whole roster as toggle chips). A **mode toggle** previews both
  flows — _Pick players_ (Start / Edit) and _Record result_ (Finish, with a one-tap
  segmented durak / first-out / last-out control whose live validation reuses the real
  `outcomeCountError`). Selection / outcome state is local demo state (nothing is saved);
  the **Add a guest** control appends to the in-memory roster only (no DB write).
- **Entry points** — an **"Explore other player selection ideas →"** link sits below the
  action buttons on the **Start** (`/games/new`) and **Finish** (`/games/[id]/finish`)
  pages while we evaluate.
- **Files:** `src/app/games/selector-demo/{page.tsx,selector-demo.tsx,players.ts}` plus
  the two links above. The demo route is self-contained and **safe to delete** once a
  direction is chosen.
- **Status:** decided — the **Chip grid** variant was chosen and is now the live
  selector in `StartGameForm` / `EditGameForm` / `FinishGameForm` (see the
  "Chip-grid player selector" entry above). The demo route stays for now as a
  reference/comparison playground (it now keeps the old **Search-to-add** pattern
  as a fourth variant) and remains **safe to delete**; the temporary "Explore
  other player selection ideas" links still point at it.

## Done

### Milestone 1 — Project scaffold & deploy ✅

- Next.js (App Router) + TypeScript + Tailwind v4, `src/` layout, pnpm.
- ESLint (flat config) + Prettier wired together; `lint` and `format:check` clean.
- "Hello Durak Tracker" landing page + app metadata.
- Public GitHub repo; **Vercel auto-deploy on push to `main`** (CI/CD confirmed end
  to end via the live URL).

### Milestone 2 — Schema ✅

- Supabase project `durak-tracker` (ref `wjdubpkmzhsfocvgsjuv`, `us-east-2`, PG 17).
- Full v0.3 schema applied via `supabase db push`:
  `trump_suit` enum; `groups` (with `timezone`), `group_members`, `players`,
  `games`, `game_players`; FK + partial-unique indexes; CHECK constraints.
- Integrity: deferred constraint triggers (min-3-players, exactly-one-durak);
  mutual-exclusion CHECK; `updated_at` triggers.
- RLS on all tables via `group_members`; `SECURITY DEFINER` helpers; `create_group`
  onboarding RPC.
- `supabase/seed.sql` (1 group, 4 players incl. 2 guests, 4 games).
- **Validated against the live DB:** all four negative constraint tests rejected;
  RLS cross-group isolation confirmed; `create_group` verified; core stats queries
  (durak rate, trump frequency, avg duration, last durak) return correct results.

### Milestone 3 — Auth ✅

**Tested end to end with Google** (login → onboarding → create group → protected
home):

- `@supabase/ssr` + `@supabase/supabase-js`; generated DB types
  (`src/lib/supabase/database.types.ts`).
- Browser + server Supabase clients; `proxy.ts` session refresh + route protection
  (verified: `/` and `/onboarding` redirect to `/login` when unauthenticated).
- Login page (**Google**; Facebook button removed until the provider is configured);
  `/auth/callback` + `/auth/signout` routes.
- Onboarding page → `create_group` RPC; protected home (redirects to login /
  onboarding).
- Supabase: **Google** provider enabled; URL config set (Site URL + `localhost` /
  Vercel redirect allow-list). Publishable key in `.env.local`.

Deferred out of M3 to the [roadmap](./roadmap.md) post-v1 backlog: **Facebook
login** (_shipped in M12, along with Discord_; see [oauth-setup.md](./oauth-setup.md))
and **auth UX polish** (custom auth domain +
consent-screen branding — see "Polish / UX backlog" below).

### Milestone 4 — Core flow ✅

Add players (incl. guests) and log a game, persisted to the DB:

- Installed **Zod** + **React Hook Form** (`@hookform/resolvers`).
- Shared Zod schemas (`src/lib/validation/`): add-player; log-game with the
  **min-3-players / exactly-one-durak** invariants validated client-side and
  re-validated in the server action.
- **`log_game` RPC** (migration `20260616060126_log_game.sql`, pushed to remote;
  types regenerated). Inserts the game + all `game_players` in one transaction so
  the deferred integrity triggers validate at COMMIT — two separate PostgREST
  inserts can't (the game would commit player-less). `SECURITY INVOKER`, so RLS
  still gates every row; `logged_by` is set from `auth.uid()`.
- Screens: `/players` (list + add-player form) and `/games/new` (log-game form
  with per-player outcome selects, optional trump/deck/notes/times). Home links to
  both. `getCurrentGroup()` resolves the user's group (single-group for now).
- **Verified:** `pnpm lint` / `build` / `format:check` clean; `log_game` tested
  against the live DB via JWT-simulated psql (valid game OK; 2-players,
  zero-durak, and unauthenticated all rejected; every test rolled back). Changes
  reviewed and merged via PR.

### Milestone 5 — Game history ✅

List a group's games so the crew can see who's been the durak:

- **`/games`** server component: auth + `getCurrentGroup()` + an RLS-scoped query
  over `games` (uses the existing `games(group_id, started_at desc)` index, capped
  at 100). Each row shows the start time (rendered in the group's timezone), the
  durak, the participants, and trump suit / deck count when present. Embeds
  `game_players → players` in one PostgREST select.
- **Date-range filter** (`?start=&end=`): a small client component (`history-filter.tsx`)
  pushes the bounds to the URL; the server re-validates with a shared **Zod** schema
  (`src/lib/validation/history.ts`). Dates are wall-clock days in the group's
  timezone, converted to UTC instants via `src/lib/time.ts` (DST-aware, `gte` start /
  `lt` next-day-after-end). Empty state distinguishes "no games yet" from "none in
  this range".
- Home links to the history page; logging a game now redirects to `/games`.
- **Verified:** `pnpm lint` / `build` / `format:check` clean; changes reviewed
  and merged via PR.

Deferred out of M5 (see [roadmap](./roadmap.md)): **pagination** beyond the simple
100-row cap. (**Edit/delete game** was deferred here too and shipped later — see
[Edit and delete completed games](#edit-and-delete-completed-games--non-milestone).) (Duration was surfaced in the row UI
later, and per-player stats landed in M6.)

### Milestone 6 — Stats v1 ✅

Group- and player-level stats, computed from stored data (spec "Metrics"):

- **Stats migration** (`20260616120000_stats.sql`, pushed to remote; types
  regenerated). Two `SECURITY INVOKER` SQL functions — `group_stats(group_id)` and
  `player_stats(group_id, player_id)` — each returns one `jsonb` blob so the page
  does a single round trip; RLS still scopes every row to the caller's groups,
  mirroring M4's `log_game`. Raw counts come back; rates/percentages are derived in
  TS. Streaks are computed in SQL via gaps-and-islands over the player's
  participated games ordered by `started_at`.
- **`/stats`** (server component): games played, avg game duration (over games with
  both times), last durak, most durak, per-player leaderboard (games / durak count +
  rate / first- & last-out counts), games-per-player min/max/avg, and trump-suit
  frequency with %. Times rendered in the group's timezone.
- **`/stats/players/[playerId]`** (server component): the same player scoped to one
  player — durak / first-out / last-out counts & rates, plus current/longest durak
  and win (first-out) streaks. Route param validated with **Zod** (`z.uuid()`); the
  player is re-checked against the current group (defense in depth) → `notFound()`
  otherwise. Both pages parse the RPC result with Zod for a typed shape.
- **Empty states**: group with no games → "Log a game"; player with no games → a
  "hasn't played any games yet" message.
- Home links to group stats; the players list and the group leaderboard link to each
  player's stats page.
- **Group switcher (dev/testing convenience):** the home "Your groups" list is now
  tappable; a `switchGroup` server action stores the choice in a cookie
  (`durak_group_id`) that `getCurrentGroup()` reads (falling back to earliest-created
  when unset/invalid), so a user in more than one group can flip the active group that
  stats / history / players key off. Added so the owner can test against the seeded
  **Run Club** group and their real group from one account — a stop-gap until a
  separate Dev DB exists (see [roadmap](./roadmap.md)). The owner account was added to
  Run Club manually (group_members + a `players` row) via psql; this is live-DB data,
  not a migration.
- **Verified:** `pnpm lint` / `build` / `format:check` clean; migration applied via
  `db push` (Postgres validated the function definitions on create); manual
  review/test pass done before merge.

Deferred out of M6 (see [roadmap](./roadmap.md)): **cross-group /
account-level aggregates** (registered players only) and any
**charts/visualizations** beyond simple numbers. The per-game `round_count` metric
isn't captured at log time yet, so it isn't surfaced. Linking to player stats from
the history list was left out (history doesn't carry player ids); links come from
home, the players list, and the group leaderboard. **Time-span buckets** and
**head-to-head** shipped later in Stats v2 (below).

### Stats v2 — windows, head-to-head, recent form ✅

Extends M6 (migration `20260620120000_stats_improvements.sql`, pushed; types
regenerated). See [architecture.md](./architecture.md#stats-v2--time-windows-head-to-head-recent-form)
for the RPC details.

- **Time-span toggle.** `group_stats` / `player_stats` gained a `p_window`
  (`all`/`week`/`month`/`year`, group-timezone bucketed); both pages render a segmented
  toggle as links (`?window=`), keeping them server components. On the player page the
  window scopes the headline counts; streaks (labelled "all-time") and recent form are not
  windowed.
- **Head-to-head.** New `head_to_head` RPC → a per-opponent durak-split list on the
  player page; `group_stats` returns the group's **biggest rivalry** card.
- **Recent form.** `player_stats.recent_form` → a chip strip of the last 10 results.
- **Longest / shortest game** cards added to `/stats`; the **"Games per player"** stat
  moved up into the primary overview (below "Most durak").
- **Champion + rate sort.** The leaderboard re-sorts by durak rate and highlights the
  lowest-rate "champion" (min 3 games).
- **Verified:** `tsc` / ESLint / Prettier clean; **117** unit tests pass (new coverage for
  the windows, head-to-head, and recent-form schemas); all four RPCs runtime-checked
  against the live DB via `psql` (window buckets, rivalry, durations, recent form, and the
  opponent splits all return correct data).

Still deferred to Stats v3 (see [roadmap](./roadmap.md)): cross-group aggregates, durak
rate by trump suit, streaks on the group leaderboard, and table-size/deck distribution.

### Milestone 7 — Home & navigation revamp ✅

Home centers on the user's real group and recent activity; group management moved
to its own screen:

- **Default active group = most-played** (`20260616130000_most_played_group.sql`,
  pushed to remote; types regenerated). A `SECURITY INVOKER` `most_played_group()`
  RPC counts the caller's `game_players` (joined via `players.auth_user_id =
auth.uid()`) grouped by group, tie-break earliest-created, over a `LEFT JOIN` of
  every member group so a user with no games still resolves. `getCurrentGroup()` now
  uses it: the `durak_group_id` cookie still wins; the RPC is the fallback; an
  earliest-created query is the defensive last resort. RLS still scopes every row.
- **Last 6 games on home.** The `/games` history query was extracted into a shared
  `src/lib/data/games.ts` (`getGameHistory`) reused by home (limit 6, no filter) and
  the history page (capped, date-range filter). Row markup moved to a shared
  `src/components/game-list.tsx` (`GameList`).
- **New `/group` (Manage group) page** links to Manage Players, to the switch page,
  and holds the create-new-group form. The create form was generalized into
  `src/components/create-group-form.tsx` (reused by onboarding); `createGroupAction`
  moved to `src/app/actions.ts` and now sets the active-group cookie so a just-created
  group becomes active.
- **Dedicated `/group/switch` page** — a simple tap-to-switch list of the user's
  groups (the switcher was pulled out of Manage group). _(Later removed: switching
  moved back onto `/group` — see **Group management rework** below.)_
- **Group switching root-cause fix (`z.uuid()` → `z.guid()`).** The switcher "did
  nothing" because `switchGroup` validated the posted `groupId` with `z.uuid()`, and
  Zod 4's `z.uuid()` enforces RFC-9562 version/variant bits — which the DB's ids
  (e.g. `a0000000-…` groups, `b0000000-…` players) don't satisfy — so the action
  failed validation and returned early. Same strictness silently blanked the stats
  pages (the `group_stats`/`player_stats` result parse), the player-stats route param,
  and `log_game` participant validation. Switched all five id checks to `z.guid()`
  (shape-only, still accepts real v4 ids). `switchGroup` also now
  `revalidatePath("/", "layout")` before `redirect("/")` so the post-switch home isn't
  served stale from the client Router Cache.
- **Home layout.** A single primary **Log a game** action; the group name links to
  `/group` and a "Change group →" link beside it goes to `/group/switch`; a **Group
  stats** summary card
  (total games played + top durak, "More stats →" to `/stats`); and **Recent games**
  (last 6, "View all →" to `/games`). The standalone Game history / Group stats /
  Manage group buttons were dropped — those destinations are reachable from the new
  inline links — leaving a cleaner page that surfaces more information. The signed-in
  account is shown on the sign-out button at the bottom (**Sign out as &lt;email&gt;**)
  rather than a separate "Signed in as" line.
- **Verified:** `pnpm lint` / `build` / `format:check` clean; migration applied via
  `db push` (Postgres validated the function on create). `most_played_group()` tested
  against the live DB via JWT-simulated psql as real members — the owner (8 games in
  Test Group, 0 in Walla Walla) resolves to Test Group, a single-group member gets
  their group, and a non-member gets null (RLS holds).

### UI polish — aurora theme refresh ✅ (non-milestone)

A visual pass on top of M7 (branch `ui-tweaks`); no schema or data changes.

- **Brand theme via design tokens.** `src/app/globals.css` defines an "aurora"
  gradient palette (teal → blue → violet → pink) plus reusable utility classes —
  `.btn-brand` (gradient CTA), `.app-bg` (soft brand-tinted background glows),
  `.card-surface` (frosted card), `.text-brand-gradient` (gradient headings).
  Applied across login, onboarding, home, the game list, and the log-game /
  create-group forms; light + dark mode aware. Retuning the palette is a
  one-place token edit.
- **Google icon** added to the _Continue with Google_ button (official multicolor
  "G" mark, inline SVG in `src/app/login/page.tsx`).
- **Home stats refresh** (supersedes M7's "total games played + top durak" card):
  a **🤡 Last durak** heading block under the _Log a game_ button, then a **Group
  stats** section with **games played** + **avg game time** side by side and a
  full-width **most durak** card (full width so longer names fit). Avg game time
  reuses the existing `formatDuration` helper and the `group_stats` RPC's
  `avg_duration_seconds` — no new query.
- **Verified:** `tsc --noEmit` / `eslint` clean.

### Milestone 8 — Two-part game logging ✅

Logging is split into **start** (game created in-progress with a roster) and
**finish** (record outcomes + mark completed). Replaces the M4 one-shot flow.

- **Schema** (`20260616140000_two_part_logging.sql`, pushed to remote; types
  regenerated). New `game_status` enum (`in_progress` | `completed`) +
  `games.status` (default `in_progress`; existing games backfilled to
  `completed`) + a `games (group_id, status)` index. The deferred integrity check
  (`check_game_player_integrity`) is now **status-aware**: an in-progress game
  needs only **≥1 player**; the **≥3 players / exactly-one-durak** invariants apply
  only once a game is **completed** (re-checked when finish flips the status).
- **RPCs** `start_game` and `finish_game` (`SECURITY INVOKER`, mirroring `log_game`).
  `start_game` inserts the game + starting roster, stamping `started_at` and setting
  `logged_by = auth.uid()`. `finish_game` is **authoritative**: it stamps
  `ended_at`, flips status to completed, and reconciles the roster (upserts
  outcomes onto starters, inserts latecomers, drops no-shows) — all in one
  transaction so the deferred trigger validates at COMMIT. `log_game` (M4) is left
  in place but unused; a standalone add-players RPC was folded into `finish_game`'s
  reconciliation (deferred as a separate RPC).
- **RLS:** two-part logging makes `games` and `game_players` **updatable** (and
  `game_players` **deletable**) by group members — a deliberate departure from the
  v1 insert-only stance, needed to finish a game. Scope mirrors the existing select
  policies (`is_group_member` / `is_member_of_game`). General-purpose edit/delete of
  a completed game was deferred here and shipped later (see the edit/delete entry
  below); the app only mutates via the RPCs.
- **Stats scoped to completed games** (`20260616150000_stats_completed_only.sql`):
  `group_stats` / `player_stats` re-defined with a `status = 'completed'` filter so
  an in-flight game doesn't skew counts, "last durak", or durations.
- **UI:** `/games/new` is now **"Start a game"** (pick ≥1 player + optional
  trump/deck/notes; no time/outcome fields). New **`/games/[id]/finish`** pre-fills
  the started roster, lets you add/remove players and set each outcome, then saves.
  **No time fields** in the start/finish flows — `started_at` / `ended_at` are stamped
  server-side (they can be corrected afterwards from the edit-game screen). In-progress games are surfaced on
  **home** and **`/games`** via a shared `InProgressGames` component with a
  **Finish →** CTA; the completed history list (and home "recent") excludes them.
- **Verified:** `pnpm lint` / `build` / `tsc --noEmit` clean (Prettier clean on
  changed files). Migrations applied via `db push`; types regenerated from remote.
  Constraint behaviour tested against the live DB via JWT-simulated psql (rolled
  back, deferred triggers forced with `SET CONSTRAINTS ALL IMMEDIATE`): start with
  ≥1 player OK; start with 0 players rejected; finish with 2 players rejected; finish
  with 3 + one durak OK (incl. adding a latecomer); finish with zero durak rejected;
  unauthenticated rejected; and in-progress games confirmed excluded from
  `group_stats`. Owner does the manual UI pass before merge (per the convention).

### Milestone 9 — Start-from-existing + quick add + search ✅

Frictionless back-to-back games with a dozen+ players, building on M8's start flow:

- **Roster ranking RPC** (`20260616160000_group_roster.sql`, pushed to remote; types
  regenerated). `group_roster(group_id)` — `SECURITY INVOKER`, like `most_played_group`
  / `group_stats` — returns the group's players ranked by **completed** games played
  (desc), then name. Guests and never-played members still appear (LEFT JOIN,
  `games_played = 0`). Backs a new `getGroupRoster` data helper
  (`src/lib/data/players.ts`) used by both the start and finish pages (replacing their
  alphabetical `players` queries).
- **Name search** — the start/finish player pickers show a client-side search box once
  the roster exceeds 6 players. It filters rows by name as you type but always keeps
  **selected** players visible, so searching never hides who's already in. Ranking is
  server-side (the RPC); search is pure client-side filtering over the loaded roster —
  no extra round trip.
- **Add a guest on the fly** — a shared `AddGuestInline` component
  (`src/components/add-guest-inline.tsx`) in both flows reuses `addPlayerAction`, which
  now returns the created player (`{ id, display_name }`). On success the new guest is
  appended to the field array **pre-selected**, so a walk-up player is added without
  leaving the start/finish screen. Validation mirrors the standalone add-player form
  (shared `addPlayerSchema`).
- **"Start again"** — each completed game in `GameList` (home + history) links to
  `/games/new?from=<gameId>`. The start page validates `from` (`z.guid()`), loads that
  game's roster via a new `getGameParticipantIds` helper, and passes it as
  `preselectedIds` so the prior roster is pre-checked. Unknown/foreign ids are ignored
  (RLS-scoped), and players since removed simply don't pre-select — no crash.
- **Demo seed decision (resolved):** the 36 Walla Walla Run Club demo games **stay in**
  the canonical `supabase/seed.sql` (not split into a standalone `supabase/demo/`
  script), so a fresh reseed always reproduces the populated group the owner flips to
  for testing.
- **Verified:** `pnpm tsc --noEmit` / `lint` / `build` clean; Prettier clean on changed
  files (incl. the regenerated types). Migration applied via `db push`; types
  regenerated from remote. `group_roster` tested against the live DB via JWT-simulated
  psql as authenticated members (`current_user = authenticated`, in a transaction so
  `SET LOCAL` applies): ranking ordered games-played desc (Michael tops Walla Walla at
  25), all 20 players returned incl. zero-game guests, the non-increasing order
  invariant holds; and RLS holds — a non-member and a cross-group member both get 0
  rows for a group they don't belong to, while their own group returns the full roster.
  Owner does the manual UI pass before merge (per the convention).

### Milestone 10 — Account claiming ✅

A group member shares a single-use link that ties a guest player to the right
person's account. Folds the backlog "group invitations" + "guest player claiming"
items into one flow — claiming a player both links the account and joins the group:

- **Schema** (`20260616170000_player_claims.sql`, pushed to remote; types
  regenerated). New `player_claims` table (`token` PK, `group_id`, `player_id`,
  `created_by`, `created_at`, `expires_at` default `now() + 7 days`, `claimed_by`,
  `claimed_at`) — links are **single-use, active 7 days**. Added the
  **`players_one_account_per_group`** partial unique index
  (`(group_id, auth_user_id) where auth_user_id is not null`) — the
  one-account-per-person-per-group guard the claim flow relies on, which didn't
  exist before M10. RLS: members can `select` / `insert` claims for their own
  groups; the redemption lifecycle goes through the RPCs (no client update/delete).
- **RPCs.** `create_player_claim(player_id)` — `SECURITY INVOKER` (RLS gates the
  player it can see), additionally requires the player to still be a guest.
  `claim_details(token)` and `claim_player(token)` are **`SECURITY DEFINER`**
  because the claimer isn't a group member yet (RLS would hide the group/player and
  block the `group_members` insert). `claim_details` returns a coarse status
  (`valid` / `expired` / `claimed` / `not_found`) + group/player names for the
  landing page (granted to `anon` too, for signed-out visitors). `claim_player`
  locks the claim row `for update`, validates not-used / not-expired / still-a-guest
  / caller-has-no-player-in-group, then links the player, inserts the membership,
  and stamps the link used — all in one transaction.
- **UI.** `/players` shows a **"Share claim link"** button on each **guest** row
  (`ClaimLinkButton`) — mints a link and shares via the **Web Share API** (text /
  email / Messenger), falling back to copy-to-clipboard. New public
  **`/claim/[token]`** page (added to `PUBLIC_PATHS`) shows who/what is being
  claimed and the link status; signed-out visitors get a **Sign in with Google**
  CTA that returns to the claim page (`/auth/callback?next=/claim/<token>`),
  signed-in non-members get a **Claim** button, and the expired / already-claimed /
  already-a-member cases each render a clear message.
- **Verified:** `pnpm tsc --noEmit` / `lint` / `build` clean; Prettier clean
  (incl. regenerated types). Migration applied via `db push`; types regenerated
  from remote. RPCs tested against the live DB via JWT-simulated psql (one
  transaction, rolled back; a throwaway `auth.users` claimer): mint-for-guest OK;
  mint on a linked player rejected ("already linked"); mint on an unseeable player
  rejected via RLS ("not found"); `claim_details` valid→claimed; redeem links the
  player + adds the membership + marks the link used; re-redeem rejected ("already
  used"); expired link rejected (details + redeem); caller who already has a player
  in the group rejected; unauthenticated rejected. Owner does the manual UI pass
  before merge (per the convention).

### Milestone 11 — PWA polish + mobile design pass ✅

Turns the app into an installable PWA and does a focused mobile UX/consistency pass.
No data-model changes beyond the discard RPC below.

- **PWA layer.** Web App Manifest via Next's `app/manifest.ts` (standalone display,
  dark theme, portrait); generated icons via `next/og` `ImageResponse` — `app/icon.tsx`
  (favicon), `app/apple-icon.tsx` (Apple touch), and `app/icons/[size]/route.tsx`
  (192 / 512 / maskable-512), all rendering the **🃏 joker brand mark** through
  **Twemoji** (_since replaced — see the PWA install fix and jester-mark entries below_) (the default OG font lacks color emoji). A dismissible **install prompt**
  and a **hand-written service worker** (`public/sw.js`, registered by `service-worker.tsx`)
  that cache-firsts Next static assets / icons for offline shell loading. **`next-pwa`
  was evaluated and dropped** — it's webpack-only and Next 16 defaults to Turbopack (the
  build errors on a webpack config) — so the SW is hand-written instead. The install
  prompt uses `useSyncExternalStore` to subscribe to the `beforeinstallprompt` event
  (Chrome/Edge only); on iOS Safari, a fallback banner guides users to
  Share → Add to Home Screen. A tiny inline script in the root layout captures the event
  before React hydrates to avoid a race condition.
- **Shared navigation.** A sticky **header** (joker wordmark → home + hamburger
  `NavMenu`) and a fixed **bottom tab bar** (`BottomNav`: Home / Games / Stats /
  Players) now live in the root layout, rendered for signed-in users on every page.
  The hamburger menu holds **Start a game · View stats** then **Switch group · Manage
  group · Manage account · Sign out**. New **`/account`** stub page (shows the
  signed-in email + sign-out; settings deferred). Footer carries the repo link and
  "Logged in as &lt;email&gt;".
- **Mobile correctness & touch.** `viewport-fit=cover` + `env(safe-area-inset-*)`
  padding on the header / footer / bottom bar / install prompt (fixes content under the
  iOS notch in the installed PWA, given the `black-translucent` status bar); per-scheme
  `themeColor`; 44px minimum touch targets (hamburger, filter/claim buttons) with
  `active:` press feedback.
- **Visual unification.** `.app-bg` moved to `<body>` (base color baked in, glows
  fixed to the viewport) so every page shares the ambient gradient; all remaining plain
  `rounded-lg` white cards (Stats, player stats, Players, Switch group, start/finish
  player rows, empty states) migrated to the frosted **`card-surface rounded-2xl`**
  brand look. Brand mark unified on the **joker** across header, auth heroes, and app
  icons (was a mix of 🃏 and ♠️). Durak badge recolored from flat red to the aurora
  **pink** (`.badge-durak`); recent-games rows show their **duration**; "Start again
  with this roster" → **"Play again"**.
- **Discard a game** (`20260617120000_discard_game.sql`, pushed to remote; types
  regenerated). A started-but-unfinished game can be **discarded (deleted)** from the
  finish page — `discard_game(game_id)` (`SECURITY INVOKER`) deletes the game and
  cascades to `game_players`, gated by a new **`games_delete`** RLS policy scoped to
  group members and **`status = 'in_progress'`** only (a completed game is instead
  soft-deleted by its logger — see the edit/delete entry below).
- **Start-form player picker** now lists **only selected** players (each with Remove),
  with search-to-add surfacing the rest of the roster — instead of showing the whole
  roster as checkboxes.
- **Verified:** `pnpm tsc --noEmit` / `lint` / `build` clean. Migration applied via
  `db push`; `discard_game` (SECURITY INVOKER) and `games_delete` (delete policy)
  confirmed present in the live DB. Generated joker icon visually verified (real
  Twemoji jester card, not a tofu box). Owner does the manual UI pass before merge
  (per the convention).

### Milestone 12 — Account management + OAuth expansion ✅

Full `/account` page replacing the stub:

- **Theme switching** — System (default) / Light / Dark via `next-themes`. Injects a
  blocking script before first paint to avoid flash. Tailwind v4 dark variant updated
  to class-based (`@variant dark (&:where(.dark, .dark *))`); CSS variables migrated from
  `@media (prefers-color-scheme: dark)` to `.dark { ... }` selectors.
- **Display name editor** — single global name field; updates all `players` rows linked
  to `auth_user_id` at once. Server action with Zod validation (trimmed, 1–50 chars),
  success/error feedback inline.
- **Sign-in methods** — shows each provider (Google / Facebook / Discord) as connected or
  unconnected. "Disconnect" calls Supabase `unlinkIdentity`; disabled when only one
  provider is linked to prevent lockout. "Connect" calls Supabase `linkIdentity` with
  `redirectTo: /auth/callback?next=/account`.
- **Facebook + Discord login** — added buttons to the login page alongside Google.
  Provider SVG icons (official Facebook `f` mark in #1877F2; Discord Clyde in #5865F2).
- **Navigation cleanup** — removed redundant `← Home` back links from all secondary pages
  (`/games`, `/stats`, `/players`, `/group`, `/account`); header logo already links home.
  Hamburger menu cleaned up: removed "View stats" (it's in the bottom nav); renamed
  "Manage account" → "Account".
- **Manual steps required (owner):**
  - Enable Facebook provider in Supabase → Auth → Providers (see
    [oauth-setup.md](./oauth-setup.md)). Facebook requires Meta app Live mode for public
    users; works immediately for app admins/testers.
  - Enable Discord provider in Supabase → Auth → Providers (no review gate, works for
    any Discord user).
  - Enable **"Allow manual linking"** in Supabase → Auth → Settings for the Connect
    button to work.
- **Verified:** `pnpm lint` / `format:check` / `test` (64 tests passing) / `build` clean.
  TypeScript clean. Owner does manual UI pass before merge.

### Edit and delete completed games ✅ (non-milestone)

Resolves the long-deferred "edit/delete game" item (migration
`20260617140000_edit_delete_games.sql`; RPC details in
[architecture.md](./architecture.md#edit-and-delete-completed-games)).

- **Edit** — `/games/[id]/edit` (linked from the game card and the detail page) edits
  start and end time (in the group's timezone), trump, deck, notes, and the roster /
  outcomes via `edit_completed_game`. Restricted to the game's original logger.
- **Delete** — a "Delete game" button on the edit form soft-deletes the game
  (`deleted_at`, logger only). Deleted games drop out of history, the detail page, and
  the stats RPCs; the row is kept.
- **Mid-game edits** — `update_game` lets the finish page save roster/detail changes
  while the game stays in progress.
- **Related fix** — `games_update` RLS was loosened to membership-only so any member can
  finish a game (see Housekeeping).
- **Known gap:** `group_roster` doesn't yet exclude soft-deleted games, so the Players
  page count and picker ranking can include them (tracked in the roadmap).

### Admin area — account authority v0 ✅ (non-milestone)

First operator-only area, at `/admin`, reachable from the hamburger menu (the link
renders only for admins). Groundwork for a future "account authority" role.

- **Authorization** — single [`isAdmin`](../src/lib/admin.ts) helper, today an
  email allowlist (`ADMIN_EMAILS` = `fsamuels@gmail.com`, case-insensitive). The page
  returns `notFound()` for non-admins so the area isn't advertised; the menu link is
  gated by the same check passed from the root layout. Planned: move the allowlist to a
  DB-backed authority model — `isAdmin` is the only call site to change.
- **First feature: external authenticated accounts** — lists every external (OAuth)
  identity in the system (Google / Facebook / Discord), newest sign-in first, with
  provider, name/email, and linked / last-sign-in timestamps.
- **System overview** — a summary section at the top of the page: number tiles
  (groups, registered users, players + guests, games + in-progress) plus an insights
  card (games this week/month, active groups this week, most active group). Backed by
  the `admin_system_stats()` `SECURITY DEFINER` function
  (`20260701000000_admin_system_stats.sql`, one row of service-role-only aggregates)
  via [`getSystemStats`](../src/lib/data/system.ts).
- **Collapsible, filterable lists** — the external-accounts and claim-links lists now
  start collapsed (headers/descriptions stay visible) via
  [`CollapsibleSection`](../src/app/admin/collapsible-section.tsx); a failed section
  starts expanded so its error shows. Claim links can be filtered by status
  (Outstanding / Expired / Claimed) with client-side chips that double as the
  per-status count summary.
- **Service-role path** — the first server-side use of `SUPABASE_SERVICE_ROLE_KEY`.
  [`createAdminClient`](../src/lib/supabase/admin.ts) (RLS-bypassing, server only) backs
  [`listExternalAccounts`](../src/lib/data/accounts.ts). Full model in [admin.md](./admin.md).
- **GoTrue bypass** — `auth.admin.listUsers` returns HTTP 500 `unexpected_failure`
  ("Database error finding users") on this project. Fixed by a `SECURITY DEFINER`
  function `admin_list_external_accounts()` (`20260620000001_admin_list_users.sql`) that
  queries `auth.users ⋈ auth.identities` directly, granted to `service_role` only.
  `listExternalAccounts` calls it via `supabase.rpc()`.
- **Verified:** `pnpm lint` / `format:check` / `test` (126 tests passing) / `build`
  clean. Note: `SUPABASE_SERVICE_ROLE_KEY` must be set in Vercel (already required) for
  the accounts list to load. The `admin_system_stats` migration must be applied
  (`supabase db push --remote`) and `database.types.ts` regenerated for the overview to load.

### Automated test suite ✅ (non-milestone)

> **Candid note:** an automated test suite should have existed from **M1**. Shipping
> milestones 1–11 with zero automated tests — leaning entirely on manual checks and
> JWT-simulated `psql` for DB invariants — was a significant oversight in how this
> project was built. This entry is the first step at correcting it; the follow-ups
> below are the rest.

- **Vitest** (two projects: a Node env for `src/lib`, jsdom + React Testing Library
  for components); `pnpm test` / `test:watch` / `test:coverage`. **195 tests in 22 files** now cover the
  timezone helpers ([src/lib/time.ts](../src/lib/time.ts)), every Zod schema
  ([src/lib/validation/\*](../src/lib/validation/)), the auth-middleware public-path
  guard, the About-page summarizers, the admin gate, the avatar extractor, and a set
  of components (`BottomNav`, `NavMenu`, `GameList`, `GroupDetails`, `Avatar`, `Logo`,
  `LandingPage`, `PlayerChipGrid`, and the admin claims / add-to-group sections). (It
  started at 64 tests.)
- **CI** ([.github/workflows/ci.yml](../.github/workflows/ci.yml)) runs lint →
  format:check → test:coverage → build on every push/PR, and a separate
  [Docs workflow](../.github/workflows/docs.yml) runs `pnpm check:links` (markdown link
  checker). Free on GitHub-hosted standard runners
  (public repo).
- **Coverage today:** the pure-logic / validation layer and the components listed above
  are covered. **Pages/routes, `actions.ts` server actions, most of `src/lib/data/*`,
  the Supabase clients, and the remaining components are still untested**, and the
  database layer (RPCs, RLS) has no automated tests. The measured percentage is shown on
  the About page and explained in [D-1](decisions.md). See the two testing follow-ups in
  [roadmap.md](./roadmap.md#testing-follow-ups).

### Tweaks — flow & stats polish ✅ (non-milestone)

A small batch of real-usage refinements (branch `fsamuels/tweaks-2`); no schema or
data-model changes.

- **Start form pre-selects the creator.** `/games/new` now default-selects the player
  linked to the signed-in user (`getCurrentUserPlayerId` — `players.auth_user_id =
auth.uid()` in the current group), merged with any "Play again" roster. So the person
  logging the game no longer has to add themselves.
- **Finishing a game lands Home.** `finishGameAction` now redirects to `/` (was
  `/games`).
- **Back-link cleanup.** Removed the per-page **"← Home"** links from every screen
  (group, switch, players, account, games, new game, finish, stats) — the bottom tab
  bar already covers Home.
- **Stats reordering.** Group-stats page now shows **Trump suit frequency above** the
  players leaderboard. The home **Group stats** card was reordered to **most durak →
  games played / avg time → top suit**, and a new **top suit** tile was added (backed by
  a `topTrumpSuit` helper in `lib/validation/stats.ts`).
- **Verified:** `pnpm lint` / `build` / `test` clean; new/changed files pass
  `prettier --check`.

### Group management rework ✅ (non-milestone)

A focused pass on the Manage group flow (branch `group-management`); no schema or
data-model changes. Resolves the "clean up & improve group management" backlog item.

- **Switching moved back onto `/group`.** The dedicated `/group/switch` page was
  removed; its tap-to-switch list now lives inline at the top of the Manage group page
  via a reusable `src/components/group-switcher.tsx` (still posts to the `switchGroup`
  server action). The header (hamburger) menu's standalone **Switch group** entry was
  dropped — **Manage group** is the single entry point.
- **Manage group page hierarchy.** Top-to-bottom: a **group-details** card, then
  **Switch group**, then **Players** (Manage players link), then a top-level **Create
  group** heading + form — so switching, managing, and creating read as distinct steps
  instead of a flat stack of buttons.
- **Group-details card.** A new `getGroupDetails` helper
  ([src/lib/data/groups.ts](../src/lib/data/groups.ts)) returns the active group's
  owner (the creator's player display name, resolved via `players.auth_user_id =
groups.created_by`), creation date, timezone, and RLS-scoped member / player / game
  counts; `src/components/group-details.tsx` renders them. A `formatDateInTz` helper was
  added to `lib/time.ts` for the date-only label.
- **Tests:** `group-details.test.tsx` (facts, pluralized counts, owner/viewer states),
  `nav-menu.test.tsx` (Manage group present, Switch group gone), and `formatDateInTz`
  cases in `time.test.ts`.
- **Verified:** `pnpm lint` / `build` / `test` clean; new/changed files pass
  `prettier --check`.

### Profile pictures ✅ (non-milestone)

Authenticated players' OAuth profile pictures now appear next to their names across
the app (branch `claude/user-profile-pictures-om0zg6`).

- **`group_player_avatars(group_id)` RPC** (`20260620000000_group_player_avatars.sql`).
  A **`SECURITY DEFINER`** SQL function (it must read `auth.users`, unreadable by the
  `authenticated` role) returning only `(player_id, avatar_url)` and gated to group
  members via `is_group_member` in the `WHERE` — so a regular member page can show
  avatars without the service-role key, and no identity data beyond the picture URL
  leaks. Pictures come from `raw_user_meta_data` (`avatar_url`, falling back to
  `picture`). Backed by a `getGroupAvatars` helper (`src/lib/data/avatars.ts`) that
  returns a `Map<player_id, url>`.
- **`Avatar` component** (`src/components/avatar.tsx`) — circular picture with an
  initials fallback for guests / pictureless members; a plain `<img>`
  (`referrerPolicy="no-referrer"`) rather than `next/image` to avoid per-provider
  `remotePatterns` config.
- **Shown on:** the **players** list, the home **"most durak"** card, **everywhere** on
  the **group-stats** page (last durak, most durak, leaderboard), and the **admin**
  accounts list. **Intentionally not** on the home **🤡 last-durak** card or the
  **game-history** rows (kept uncluttered). The admin list reads pictures from the Auth
  Admin API `identity_data` via the same `pickAvatarUrl` extractor (`avatarUrl` added to
  `ExternalAccount`).
- **Tests:** `avatar.test.tsx` (picture vs. initials fallback, decorative alt /
  no-referrer, name parsing) and `avatars.test.ts` (`pickAvatarUrl` precedence/guards
  and `getGroupAvatars` row→map mapping). **111 tests passing.**
- **Verified:** `pnpm lint` / `format:check` / `test` / `build` clean. **Manual step
  (owner):** apply the migration via `supabase db push` (the function reads `auth.users`,
  so it can't run under the anon path) — pending until the branch merges.

### Stats charts — phase 1 ✅ (non-milestone)

Four Recharts v3 visualisations added to the stats pages (branch `stats-charts`).
No schema or data-model changes — all charts consume existing RPC data.

- **Trump suit donut** (`src/components/charts/trump-donut.tsx`) — replaces the
  plain text list on `/stats`. Recharts `PieChart` donut with aurora palette
  (hearts=pink, diamonds=violet, clubs=teal, spades=blue); center label shows
  total games with a recorded trump; interactive hover tooltip.
- **Durak rate bar** (`src/components/charts/durak-rate-bar.tsx`) — horizontal
  `BarChart` (layout="vertical") inserted above the player leaderboard on `/stats`,
  showing each player's durak rate as a pink bar with a right-aligned % label.
  Players truncated to 11 chars; full name + game count in the hover tooltip.
- **Head-to-head stacked bar** (`src/components/charts/head-to-head-chart.tsx`) —
  100%-normalised stacked `BarChart` on `/stats/players/[id]`, replacing the
  per-opponent text list. Pink = this player's durak share, blue = opponent's,
  transparent grey = games where neither was durak. Tooltip shows raw counts.
- **Recent form sparkline** (`src/components/charts/recent-form-sparkline.tsx`) —
  72px `AreaChart` above the chip strip on `/stats/players/[id]`. Displays the
  last 10 games oldest→newest; Y axis 0 (first out) → 1 (durak); dots coloured
  by result; pink-to-teal gradient fill; dashed 0.5 reference line.
- **Verified:** `pnpm build` / `test` (120 tests) clean.

### Admin: add account to group + grant fix ✅ (non-milestone)

Operator-side "add this existing user to another group" (branch
`feature/add-players-to-multiple-groups`) — deliberately admin-only, since a
member-facing user search would let any group enumerate system-wide accounts.

- **`admin_add_user_to_group` RPC** (`20260709000000_admin_add_user_to_group.sql`,
  `SECURITY DEFINER`, `service_role` only) — writes the same atomic pair as
  `claim_player` (`group_members` + linked `players` row), either linking one of the
  group's guest players or creating a fresh named player, with readable errors for
  the duplicate/non-guest/blank-name cases. See
  [architecture.md](./architecture.md) and [admin.md](./admin.md).
- **UI** — each row in the `/admin` accounts list gets an inline "Add to group…"
  form ([`AddToGroupForm`](../src/app/admin/add-to-group-form.tsx)): group picker
  (already-joined groups disabled), guest-link vs. new-player choice, name
  prefilled from the provider. Backed by
  [`addUserToGroupAction`](../src/app/admin/actions.ts) (re-checks `isAdmin`) and
  [`listAdminGroupOptions`](../src/lib/data/admin-groups.ts).
- **🔐 Security fix found along the way** — Supabase's default privileges grant
  `EXECUTE` on new public functions to `anon`/`authenticated` directly, so the
  existing admin functions' `REVOKE … FROM PUBLIC` never actually restricted them:
  any client could call `admin_list_external_accounts()` / `admin_system_stats()` /
  `admin_list_player_claims()` over PostgREST RPC.
  `20260709000001_admin_fn_service_role_only.sql` revokes `anon`/`authenticated`
  on all four admin functions.
- **Verified:** psql (rolled-back transaction, live DB): new-player add creates
  both rows, guest linking works, duplicate add / non-guest link / blank name all
  rejected; `has_function_privilege` confirms all four admin functions are now
  `service_role`-only (and were anon-callable before the fix). `pnpm lint` /
  `format:check` / `test` (137 tests) / `build` clean.

### PWA install fix + designed icon ✅ (non-milestone)

The M11 install prompt never actually fired in production (branch
`claude/pwa-install-dialog-mls85c`).

- **🐛 Root cause: the auth middleware was swallowing the manifest.** The
  `src/proxy.ts` matcher's comment claimed manifest/icons were excluded, but the
  regex only excluded image-extension paths — and `PUBLIC_PATHS` listed only
  `/icons`. The browser fetches `manifest.webmanifest` **without cookies** (spec:
  credential-less), so Chrome always got a 307 → `/login` HTML page instead of the
  manifest, deemed the app uninstallable, and never fired `beforeinstallprompt`,
  signed-in or not. `/sw.js` and the `/icon`//`apple-icon` favicon routes were
  redirected the same way for logged-out visitors. Fix: manifest, `sw.js`, and
  icons are excluded in the matcher (middleware never runs for them) **and**
  listed in `PUBLIC_PATHS` (defense-in-depth), both guarded by a new
  `src/lib/supabase/middleware.test.ts`.
- **Designed icon replaces the 🃏 emoji.** New brand mark — a two-card fan with a
  gold-rimmed spade (trump suit) on the app's dark navy (`#060c14`) — lives as
  `public/icon.svg`, pre-rendered to static PNGs in `public/icons/` (192/512/1024
  `any`, 192/512 `maskable`, apple-touch 180) plus a real multi-size
  `src/app/favicon.ico`. The `next/og` `ImageResponse` routes (`icon.tsx`,
  `apple-icon.tsx`, `icons/[size]/route.tsx`) are deleted, so installability no
  longer depends on runtime image generation or the Twemoji CDN.
- **Manifest polish** — `id`/`scope` (stable app identity), `categories`, a
  maskable 192 icon, colors matched to the icon background; SW cache bumped to
  `durak-static-v2` to evict the old generated icons.
- **Manual "Install app" fallback in the hamburger menu.** Android's automatic
  banner "Not now" is intentionally session-only (not persisted, unlike iOS's
  `localStorage` dismissal), and Chrome's own engagement heuristics separately
  decide whether/when to fire `beforeinstallprompt` at all — so a user can end up
  with no automatic banner on a given load. `install-prompt.tsx` now exports the
  captured event/trigger (`useInstallPromptEvent`, `triggerInstall`) so
  `NavMenu` can render an "Install app" item near the bottom of the menu whenever
  an install prompt has been captured this page load, regardless of the banner's
  own dismissed state.
- **Verified:** local prod-mode run: `/manifest.webmanifest`, `/sw.js`,
  `/icon.svg`, `/icons/*.png` all 200 without a session (previously 307 →
  `/login`) while `/` still redirects to `/login`; manifest JSON parses with all
  four icons resolving. `pnpm lint` / `format:check` / `test` (161 tests) /
  `build` clean.

### "Fool & Fan" jester brand mark ✅ (non-milestone)

Icon rework on the clown/fool theme — durak means "fool" in Russian (branch
`claude/pwa-clown-icon-design-mfjb6k`).

- **New brand mark: a friendly jester in front of the two-card fan.** Ten
  candidate designs were explored (clown faces, jester caps, card/court-card
  variants, a spade mascot) and kept for future reference in
  `design/icon-options/` (see its README); "Fool & Fan" (option I) won on
  phone-home-screen legibility — the face carries small sizes, the cards
  provide the card-game context.
- **Full asset set re-rendered from the new `public/icon.svg`:**
  `public/icons/` 192/512/1024 `any`, 192/512 `maskable` (art pulled in to
  0.92× so nothing touches the safe-zone edge), apple-touch 180, and a
  multi-size (16/32/48) `src/app/favicon.ico`.
- **The header's 🃏 emoji is replaced by the logo** — `app/layout.tsx` now
  renders `/icon.svg` (24px, rounded) next to the "Durak Tracker" wordmark.
  Decorative 🃏 on the login/onboarding/claim pages is unchanged.
- **SW cache bumped to `durak-static-v3`** to evict the cached spade icons on
  installed clients.
- **Verified:** icons rendered from the SVG via headless Chromium and visually
  checked at 192px (`any` + `maskable`); `pnpm lint` / `format:check` / `test` /
  `build` clean.

### About page ✅ (non-milestone)

Ported from Chore Corral's About page.

- **`/about`** (signed-in only, linked from the header menu) shows credits, **this
  build** (commit SHA linked to GitHub, commit message, branch, build/commit dates,
  commit count and first commit when the clone has full history, stack versions),
  **by the numbers** (app-wide totals plus a trump-suit bar chart), **under the hood**
  (lines of code by language, routes, components, server actions, migrations, SQL
  functions, tests, dependencies, test coverage by area) and **fun facts**.
- **App-wide totals** come from the new `get_app_stats()` `SECURITY DEFINER` RPC
  (`20261013120000_app_stats.sql`) — aggregate counts only, `authenticated`-only grant.
  See [architecture.md](architecture.md#about-page-totals--get_app_stats). Until it's
  applied the section reads "App-wide totals are on the way."
- **Build info** is collected at config-load time
  ([`src/lib/collect-build-info.ts`](../src/lib/collect-build-info.ts)) and inlined as
  `process.env.BUILD_INFO`; pure summarizers + fun facts are unit tested
  (`build-info.test.ts`, `about-facts.test.ts`).
- **Coverage:** `pnpm build` now runs `pnpm test:coverage` first; CI's test step runs
  `test:coverage` too. Reported, never enforced — see [D-1](decisions.md).
- **Verified:** `pnpm lint` / `format:check` / `test` / `build` clean; a local
  production run rendered `/about` with no console errors (stats section on its
  fallback, since the RPC isn't applied yet).
- **Owner action:** `supabase db push` to apply `get_app_stats`, then regenerate
  `database.types.ts` (its entry was hand-added to match the generator's output).

### SEO landing page ✅ (non-milestone)

The app was only reachable behind a sign-in wall, so there was nothing for
search engines, link previews, or a first-time GitHub visitor to see —
closing off organic/social growth for what's otherwise a public, free tool.

- **`/` is now a public marketing landing page for signed-out visitors.**
  `src/app/page.tsx` renders the new `LandingPage` component
  (`src/components/landing-page.tsx`, + test) instead of redirecting straight
  to `/login`; signed-in users still get the existing dashboard, unchanged.
  `/` was added to `PUBLIC_PATHS` in `src/lib/supabase/middleware.ts` so the
  auth middleware stops bouncing logged-out requests to `/login` before they
  ever see it (`middleware.test.ts` updated to match).
- **Landing page content:** hero + `OAuthButtons` (sign in in one tap, no
  extra page hop), a 3-step "how it works," a feature grid, and a short "What
  is Durak?" explainer linking to Wikipedia for topical/long-tail search
  relevance — plus `WebApplication` JSON-LD structured data.
- **Crawlability:** new `src/app/robots.ts` (allows `/`, `/privacy`,
  `/data-deletion`; disallows everything behind auth, including `/claim`
  since those URLs carry single-use tokens that must never get indexed) and
  `src/app/sitemap.ts`. Both are served from `/robots.txt`/`/sitemap.xml`,
  which needed the same "no-cookie fetch" exclusion in `src/proxy.ts`'s
  matcher and `PUBLIC_PATHS` that the PWA manifest already had — a crawler
  has no session either, so without the exclusion both routes 307'd to
  `/login` (caught locally with a `curl` smoke test before landing).
- **Metadata:** `src/app/layout.tsx` gained `metadataBase` so relative
  canonical/OG URLs resolve absolutely; `src/app/page.tsx` sets a marketing
  title/description, `alternates.canonical`, and full Open Graph/Twitter
  card metadata (reusing the existing `/icons/icon-512.png` as the share
  image — no new runtime-generated image, consistent with the PWA-icon fix
  above that deliberately moved away from `next/og` `ImageResponse`).
- **README** now leads with a `🃏 Try Durak Tracker →` link right under the
  description, ahead of the status bullet, since that's the first thing a
  GitHub visitor sees.
- **Verified:** `pnpm lint` / `format:check` / `test` (178 tests) / `build`
  clean; local prod-style run confirmed `/`, `/robots.txt`, and
  `/sitemap.xml` all 200 without a session, and the rendered `<head>`
  includes the canonical link + `og:*`/`twitter:*` tags.

## Not yet implemented

- **Vitest is now in use** (see the test-suite entry above); **Playwright** e2e is still
  not installed. (**next-pwa** was evaluated in M11 and rejected —
  Turbopack-incompatible; a hand-written service worker is used instead.)
- Roadmap features (M13+): offline write queue, cross-group aggregates,
  games-over-time chart, durak-rate trend line (both need a new time-series RPC).

## Action required (owner)

- [ ] Apply the About page's `get_app_stats` migration (`supabase db push --remote`) and
      regenerate `database.types.ts`.
- [ ] 🔐 **SECURITY — rotate the credentials pasted in chat:**
  - [ ] Reset the **database password** (Supabase → Settings → Database → Reset
        database password), then update `SUPABASE_DB_PASSWORD` in `.env.local`.
  - [ ] Revoke/regenerate the **personal access token** `sbp_…` (Supabase → Account →
        Access Tokens), then re-run `supabase login` with the new one.
- [x] ~~Provide the **anon/publishable** key~~ — done (`sb_publishable_…` in
      `.env.local`). `SUPABASE_SERVICE_ROLE_KEY` still blank but not needed until we
      add server-side admin operations.

## Polish / UX backlog

The UI review of 2026-10-28 has the full write-up behind the first six items below:
problem, suggested approach, and the files involved. See
[ui-review.md](./ui-review.md).

- [ ] **Themed confirm for destructive actions.** Discard/Delete game use
      `window.confirm`. Replace it with an in-app confirm sheet, or an undo toast.
      _(Follow-up from the UI consistency pass.)_
- [x] ~~**One-tap outcomes on Finish.**~~ Done — see **One-tap outcomes on Finish /
      Edit** above.
- [x] ~~**Loading skeletons.**~~ Done — see **Loading skeletons + pending nav tab**
      above.
- [ ] **History pagination.** Add "Load more" past the 100-game cap.
- [ ] **Surface "My stats".** It is only in the hamburger menu. Link it from the
      Players tab or the home dashboard.
- [ ] **Retire `/games/selector-demo`** once a selector direction is final.
- [x] ~~**Clean up & improve group management.**~~ Done — see the **Group management
      rework** section above. The standalone `/group/switch` page was folded back into a
      single Manage group page (group-details card → switch → players → create), and the
      header menu's duplicate Switch group entry was removed.
- [ ] **Review the auth-flow text/branding.** The Google consent screen currently
      shows the raw Supabase project domain (`wjdubpkmzhsfocvgsjuv.supabase.co`, i.e.
      `NEXT_PUBLIC_SUPABASE_URL`), which can look untrustworthy to users. Options to
      evaluate: a **Supabase custom auth domain** (so the callback shows a branded
      domain) and tightening the **Google OAuth consent screen** app name/branding.
      Also review our own login/onboarding copy while we're there.

## Housekeeping

- Unused default `public/*.svg` assets from create-next-app (`file`, `globe`, `next`,
  `vercel`, `window`) are still present and can be removed.
- Public `/privacy` and `/data-deletion` pages exist (needed for Facebook's Live-mode
  review, see [oauth-setup.md](./oauth-setup.md)) and are on the middleware's
  `PUBLIC_PATHS` list.
- **Added: Husky pre-commit hook.** `pnpm install` now also sets up a
  `pre-commit` hook (`prepare` script → Husky → `lint-staged` → `prettier
--write` on staged files), so format drift gets fixed before it's committed
  instead of being caught later by CI's `format:check`. CI's check remains the
  hard backstop for a bypassed hook (`git commit --no-verify`).
- **Fixed: `finish_game` RLS bug + auth callback open redirect.** A code review
  surfaced two issues, both fixed in the same change:
  - `games_update`'s RLS policy required `logged_by = auth.uid()` on the row
    _after_ update, but `finish_game` never writes `logged_by` — so the check
    actually re-asserted the row's pre-existing logger, meaning only the player
    who started a game could finish it, even though `InProgressGames` offers the
    **Finish →** CTA to every group member. The policy now only checks group
    membership for `finish_game`'s path; `edit_completed_game` and the
    soft-delete policy keep their own explicit `logged_by`-only checks, so
    editing/deleting a completed game is still logger-restricted
    (`20260630000000_fix_games_update_finish_check.sql`).
  - `/auth/callback`'s `next` redirect target was taken from the query string
    unvalidated; a value like `next=@evil.com` turns `${origin}${next}` into a
    URL whose host is `evil.com` (the userinfo-prefix trick), an open redirect
    off a public route. `next` is now required to be a same-origin relative
    path (`src/app/auth/callback/route.ts`).
  - The same review noted `updateDisplayNameAction` (account-wide rename) only
    called `revalidatePath("/account")`, so a stale name could linger on
    `/`, `/games`, `/stats`, `/players` until those routes revalidated on their
    own. Both display-name actions now call `revalidatePath("/", "layout")`.
- **Fixed: write paths open to direct API calls.** A security review found that any group
  member could bypass the server actions and call PostgREST directly to delete or
  rewrite completed games, take over another member's player, forge claim links across
  groups, or rejoin after being removed. Fixed in
  `20261229120000_harden_write_paths.sql`; see
  [Column grants and state rules](architecture.md#column-grants-and-state-rules). The
  same change adds security headers, length limits, provider-sourced avatars, and stops
  returning claim tokens to the admin page. **Verified** by replaying each attack and
  the normal game, claim, stats and admin flows as `authenticated` against a throwaway
  Postgres (PGlite) built from the migrations.
  Applied to production 2026-12-30 and types regenerated. The Supabase CLI v3 targets a
  local stack by default, so the documented commands now pass `--remote`.
- **Added: games-played count on the Players page.** Each row on `/players` now
  shows the player's completed-games count under their name, fetched via the
  existing `group_roster` RPC (same completed-games definition the picker
  ranking uses) and merged with the alphabetical player list.
- **Added: per-group display name.** The **Manage group** page
  (`src/app/group/page.tsx`) now has a "Your name in this group" section
  (`GroupDisplayNameForm` / `updateGroupDisplayNameAction`,
  `src/app/group/actions.ts`) that renames the viewer's `players` row in the
  **active group only**, with copy clarifying that other groups keep their own
  name for them. `/account`'s display-name section (account-wide rename) now
  says explicitly that it updates the name in every group, and links to
  **Manage group** for a single-group rename.

- **Upgraded: Next.js 16.2.9 → 16.5.3 and vulnerable dependencies.** `pnpm audit
--prod` went from 42 advisories (5 critical, all in Next.js) to none. `zod`,
  `recharts`, `vitest` and Tailwind moved to patched in-range releases, and `vite`
  is now a direct dev dependency so Vitest resolves a patched version. Two moderate
  `minimatch` advisories remain in ESLint's dev-only dependency tree; clearing them
  needs a new `typescript-eslint` release.

- All secrets live in **gitignored `.env.local`**; `.env.example` is the committed
  template. Supabase auth token lives in the CLI keychain, not in any file.
