import Link from "next/link";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui";
import type { GameHistoryGame } from "@/lib/data/games";
import { formatInTz } from "@/lib/time";
import { buttonClass, cardClass, cx } from "@/lib/ui";
import {
  GREG_CARD_LABEL,
  JOEY_OUT_LABEL,
  TRUMP_SUIT_LABELS,
  type TrumpSuit,
} from "@/lib/validation/game";
import { formatDuration } from "@/lib/validation/stats";

/**
 * Renders a list of games (newest first). Shared by the home page (last 6) and
 * the full history page. Each row shows the start time in the group's timezone,
 * the durak, the participants, and trump suit / deck count when present. The
 * caller supplies `emptyState` so each page can phrase "no games" its own way.
 */
export function GameList({
  games,
  timezone,
  emptyState,
}: {
  games: GameHistoryGame[];
  timezone: string;
  emptyState: ReactNode;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {games.map((game) => {
        const participants = game.game_players ?? [];
        const names = participants
          .map((gp) => gp.players?.display_name)
          .filter((n): n is string => Boolean(n));
        const durak = participants.find((gp) => gp.is_durak)?.players
          ?.display_name;
        const gregCard = participants.find((gp) => gp.is_greg_card)?.players
          ?.display_name;
        const joeyOuts = participants
          .filter((gp) => gp.is_joey_out)
          .map((gp) => gp.players?.display_name)
          .filter(Boolean);
        const trump = game.trump_suit
          ? TRUMP_SUIT_LABELS[game.trump_suit as TrumpSuit]
          : null;
        const durationSeconds = game.ended_at
          ? (new Date(game.ended_at).getTime() -
              new Date(game.started_at).getTime()) /
            1000
          : null;

        return (
          <li
            key={game.id}
            className={cx(
              cardClass,
              "relative flex flex-col gap-2 px-4 py-3 transition-transform hover:-translate-y-0.5",
            )}
          >
            {/* Cover link: tapping anywhere on the card opens the detail page. */}
            <Link
              href={`/games/${game.id}`}
              className="absolute inset-0 rounded-2xl"
              aria-label={`View game from ${formatInTz(game.started_at, timezone)}`}
            />

            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-medium text-black dark:text-zinc-50">
                {formatInTz(game.started_at, timezone)}
              </span>
              {durak && <Badge tone="durak">Durak: {durak}</Badge>}
            </div>

            {names.length > 0 && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {names.join(", ")}
              </p>
            )}

            {gregCard && (
              <p className="text-xs text-zinc-500">
                {GREG_CARD_LABEL}: {gregCard}
              </p>
            )}

            {joeyOuts.length > 0 && (
              <p className="text-xs text-zinc-500">
                {JOEY_OUT_LABEL}: {joeyOuts.join(", ")}
              </p>
            )}

            {(trump || game.deck_count != null || durationSeconds != null) && (
              <p className="text-xs text-zinc-500">
                {[
                  trump,
                  game.deck_count != null
                    ? `${game.deck_count} deck${game.deck_count === 1 ? "" : "s"}`
                    : null,
                  durationSeconds != null
                    ? `⏱ ${formatDuration(durationSeconds)}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}

            {game.logged_by_name && (
              <p className="text-xs text-zinc-400 dark:text-zinc-500">
                Logged by {game.logged_by_name}
              </p>
            )}

            <div className="relative z-10">
              <Link
                href={`/games/new?from=${game.id}`}
                className={cx(buttonClass("primary"), "w-full")}
              >
                ↻ Play again
              </Link>
            </div>
          </li>
        );
      })}

      {games.length === 0 && emptyState}
    </ul>
  );
}
