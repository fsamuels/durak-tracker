import { badgeToneClass, cx } from "@/lib/ui";
import { GREG_CARD_LABEL } from "@/lib/validation/game";

/**
 * Marks the player who picked up the Greg card. Separate from OutcomeToggle
 * because it isn't an outcome: a player can hold it and still be the durak.
 */
export function GregCardToggle({
  name,
  active,
  onToggle,
}: {
  /** Player name, for the button's accessible label. */
  name: string;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`${name} ${GREG_CARD_LABEL}`}
      onClick={onToggle}
      className={cx(
        "h-9 rounded-xl text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60",
        active
          ? cx(badgeToneClass("neutral"), "font-semibold ring-1 ring-current")
          : "bg-black/[0.04] font-medium text-zinc-500 hover:bg-black/5 hover:text-black dark:bg-white/5 dark:text-zinc-400 dark:hover:text-zinc-50",
      )}
    >
      {active ? `✓ ${GREG_CARD_LABEL}` : GREG_CARD_LABEL}
    </button>
  );
}
