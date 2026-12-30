import { badgeToneClass, cx } from "@/lib/ui";
import { JOEY_OUT_LABEL } from "@/lib/validation/game";

/**
 * Marks a player who went out on a defence. Not one of the OutcomeToggle roles:
 * it can accompany first/last out and several players can have it.
 */
export function JoeyOutToggle({
  name,
  active,
  disabled,
  onToggle,
}: {
  /** Player name, for the button's accessible label. */
  name: string;
  active: boolean;
  /** The durak never went out. */
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`${name} ${JOEY_OUT_LABEL}`}
      disabled={disabled}
      onClick={onToggle}
      className={cx(
        "h-9 rounded-xl text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 disabled:opacity-40",
        active
          ? cx(badgeToneClass("neutral"), "font-semibold ring-1 ring-current")
          : "bg-black/[0.04] font-medium text-zinc-500 hover:bg-black/5 hover:text-black dark:bg-white/5 dark:text-zinc-400 dark:hover:text-zinc-50",
      )}
    >
      {active ? `✓ ${JOEY_OUT_LABEL}` : JOEY_OUT_LABEL}
    </button>
  );
}
