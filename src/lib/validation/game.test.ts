import { describe, it, expect } from "vitest";

import {
  outcomeCountError,
  inProgressOutcomeError,
  startGameFormSchema,
  startGamePayloadSchema,
  finishGameFormSchema,
  finishGamePayloadSchema,
  inProgressGameFormSchema,
  updateGamePayloadSchema,
  startRowsToParticipants,
  finishRowsToParticipants,
  assignOutcome,
  type Outcome,
} from "./game";

const GUID_A = "a0000000-0000-0000-0000-000000000001";
const GUID_B = "a0000000-0000-0000-0000-000000000002";
const GUID_C = "a0000000-0000-0000-0000-000000000003";

describe("outcomeCountError", () => {
  it("accepts a valid 3-player game with one durak", () => {
    expect(
      outcomeCountError({ total: 3, durak: 1, firstOut: 1, lastOut: 1 }),
    ).toBeNull();
  });

  it("rejects fewer than 3 players", () => {
    expect(
      outcomeCountError({ total: 2, durak: 1, firstOut: 0, lastOut: 0 }),
    ).toMatch(/at least 3/);
  });

  it("rejects zero duraks", () => {
    expect(
      outcomeCountError({ total: 4, durak: 0, firstOut: 0, lastOut: 0 }),
    ).toMatch(/exactly one|one player must be the durak/i);
  });

  it("rejects more than one durak", () => {
    expect(
      outcomeCountError({ total: 4, durak: 2, firstOut: 0, lastOut: 0 }),
    ).toMatch(/durak/i);
  });

  it("rejects more than one first-out", () => {
    expect(
      outcomeCountError({ total: 4, durak: 1, firstOut: 2, lastOut: 0 }),
    ).toMatch(/first out/i);
  });

  it("rejects more than one last-out", () => {
    expect(
      outcomeCountError({ total: 4, durak: 1, firstOut: 0, lastOut: 2 }),
    ).toMatch(/last out/i);
  });
});

describe("inProgressOutcomeError", () => {
  it("accepts a single player with no roles assigned", () => {
    expect(
      inProgressOutcomeError({ total: 1, durak: 0, firstOut: 0, lastOut: 0 }),
    ).toBeNull();
  });

  it("accepts a first-out without a durak yet (mid-play)", () => {
    expect(
      inProgressOutcomeError({ total: 4, durak: 0, firstOut: 1, lastOut: 0 }),
    ).toBeNull();
  });

  it("accepts fewer than 3 players (game still in progress)", () => {
    expect(
      inProgressOutcomeError({ total: 2, durak: 0, firstOut: 0, lastOut: 0 }),
    ).toBeNull();
  });

  it("rejects an empty roster", () => {
    expect(
      inProgressOutcomeError({ total: 0, durak: 0, firstOut: 0, lastOut: 0 }),
    ).toMatch(/at least one/i);
  });

  it("rejects more than one durak", () => {
    expect(
      inProgressOutcomeError({ total: 4, durak: 2, firstOut: 0, lastOut: 0 }),
    ).toMatch(/durak/i);
  });

  it("rejects more than one first-out", () => {
    expect(
      inProgressOutcomeError({ total: 4, durak: 1, firstOut: 2, lastOut: 0 }),
    ).toMatch(/first out/i);
  });

  it("rejects more than one last-out", () => {
    expect(
      inProgressOutcomeError({ total: 4, durak: 0, firstOut: 0, lastOut: 2 }),
    ).toMatch(/last out/i);
  });
});

describe("startGameFormSchema", () => {
  const base = {
    trumpSuit: "",
    deckCount: "",
    notes: "",
    gregCardPlayerId: "",
  };

  it("requires at least one selected player", () => {
    const r = startGameFormSchema.safeParse({
      ...base,
      rows: [{ playerId: GUID_A, displayName: "Ann", selected: false }],
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path.includes("rows"))).toBe(true);
  });

  it("accepts one selected player and an empty deck count", () => {
    const r = startGameFormSchema.safeParse({
      ...base,
      rows: [{ playerId: GUID_A, displayName: "Ann", selected: true }],
    });
    expect(r.success).toBe(true);
  });

  it("rejects a non-numeric deck count", () => {
    const r = startGameFormSchema.safeParse({
      ...base,
      deckCount: "two",
      rows: [{ playerId: GUID_A, displayName: "Ann", selected: true }],
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path.includes("deckCount"))).toBe(
      true,
    );
  });

  it("rejects a zero deck count", () => {
    const r = startGameFormSchema.safeParse({
      ...base,
      deckCount: "0",
      rows: [{ playerId: GUID_A, displayName: "Ann", selected: true }],
    });
    expect(r.success).toBe(false);
  });
});

describe("startGamePayloadSchema", () => {
  it("requires at least one participant", () => {
    expect(
      startGamePayloadSchema.safeParse({
        trumpSuit: null,
        deckCount: null,
        notes: null,
        participants: [],
      }).success,
    ).toBe(false);
  });

  it("accepts a valid trump suit and positive deck count", () => {
    expect(
      startGamePayloadSchema.safeParse({
        trumpSuit: "hearts",
        deckCount: 1,
        notes: null,
        participants: [{ playerId: GUID_A }],
      }).success,
    ).toBe(true);
  });

  it("rejects an unknown trump suit", () => {
    expect(
      startGamePayloadSchema.safeParse({
        trumpSuit: "wands",
        deckCount: null,
        notes: null,
        participants: [{ playerId: GUID_A }],
      }).success,
    ).toBe(false);
  });
});

describe("finishGameFormSchema", () => {
  const base = {
    trumpSuit: "",
    deckCount: "",
    notes: "",
    gregCardPlayerId: "",
  };
  const row = (
    playerId: string,
    outcome: "none" | "durak" | "first_out" | "last_out",
  ) => ({
    playerId,
    displayName: playerId,
    selected: true,
    outcome,
    joeyOut: false,
  });

  it("accepts three selected players with exactly one durak", () => {
    const r = finishGameFormSchema.safeParse({
      ...base,
      rows: [
        row(GUID_A, "durak"),
        row(GUID_B, "first_out"),
        row(GUID_C, "last_out"),
      ],
    });
    expect(r.success).toBe(true);
  });

  it("rejects two selected players (needs at least 3)", () => {
    const r = finishGameFormSchema.safeParse({
      ...base,
      rows: [row(GUID_A, "durak"), row(GUID_B, "none")],
    });
    expect(r.success).toBe(false);
  });

  it("ignores unselected rows when tallying outcomes", () => {
    const r = finishGameFormSchema.safeParse({
      ...base,
      rows: [
        row(GUID_A, "durak"),
        row(GUID_B, "none"),
        row(GUID_C, "none"),
        {
          ...row("a0000000-0000-0000-0000-000000000004", "durak"),
          selected: false,
        },
      ],
    });
    expect(r.success).toBe(true);
  });
});

describe("row -> participant helpers", () => {
  it("startRowsToParticipants keeps only selected rows", () => {
    const result = startRowsToParticipants([
      { playerId: GUID_A, displayName: "Ann", selected: true },
      { playerId: GUID_B, displayName: "Bob", selected: false },
    ]);
    expect(result).toEqual([{ playerId: GUID_A }]);
  });

  it("finishRowsToParticipants maps outcomes to boolean flags", () => {
    const result = finishRowsToParticipants(
      [
        {
          playerId: GUID_A,
          displayName: "Ann",
          selected: true,
          outcome: "durak",
          joeyOut: false,
        },
        {
          playerId: GUID_B,
          displayName: "Bob",
          selected: true,
          outcome: "first_out",
          joeyOut: false,
        },
        {
          playerId: GUID_C,
          displayName: "Cy",
          selected: false,
          outcome: "last_out",
          joeyOut: false,
        },
      ],
      GUID_A,
    );
    expect(result).toEqual([
      {
        playerId: GUID_A,
        isDurak: true,
        isFirstOut: false,
        isLastOut: false,
        isGregCard: true,
        isJoeyOut: false,
      },
      {
        playerId: GUID_B,
        isDurak: false,
        isFirstOut: true,
        isLastOut: false,
        isGregCard: false,
        isJoeyOut: false,
      },
    ]);
  });
});

describe("finishGamePayloadSchema", () => {
  const p = (
    playerId: string,
    flags: Partial<{
      isDurak: boolean;
      isFirstOut: boolean;
      isLastOut: boolean;
      isGregCard: boolean;
      isJoeyOut: boolean;
    }>,
  ) => ({
    playerId,
    isDurak: false,
    isFirstOut: false,
    isLastOut: false,
    isGregCard: false,
    isJoeyOut: false,
    ...flags,
  });

  it("accepts a valid completed game", () => {
    expect(
      finishGamePayloadSchema.safeParse({
        trumpSuit: null,
        deckCount: null,
        notes: null,
        participants: [
          p(GUID_A, { isDurak: true }),
          p(GUID_B, { isFirstOut: true }),
          p(GUID_C, { isLastOut: true }),
        ],
      }).success,
    ).toBe(true);
  });

  it("rejects a completed game with no durak", () => {
    expect(
      finishGamePayloadSchema.safeParse({
        trumpSuit: null,
        deckCount: null,
        notes: null,
        participants: [p(GUID_A, {}), p(GUID_B, {}), p(GUID_C, {})],
      }).success,
    ).toBe(false);
  });
});

describe("inProgressGameFormSchema", () => {
  const base = {
    trumpSuit: "",
    deckCount: "",
    notes: "",
    gregCardPlayerId: "",
  };
  const row = (
    playerId: string,
    outcome: "none" | "durak" | "first_out" | "last_out",
  ) => ({
    playerId,
    displayName: playerId,
    selected: true,
    outcome,
    joeyOut: false,
  });

  it("accepts a single selected player with no outcome (no durak required)", () => {
    const r = inProgressGameFormSchema.safeParse({
      ...base,
      rows: [row(GUID_A, "none")],
    });
    expect(r.success).toBe(true);
  });

  it("accepts a first-out marked before any durak", () => {
    const r = inProgressGameFormSchema.safeParse({
      ...base,
      rows: [row(GUID_A, "first_out"), row(GUID_B, "none")],
    });
    expect(r.success).toBe(true);
  });

  it("rejects when no player is selected", () => {
    const r = inProgressGameFormSchema.safeParse({
      ...base,
      rows: [{ ...row(GUID_A, "none"), selected: false }],
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path.includes("rows"))).toBe(true);
  });

  it("rejects two first-outs among selected rows", () => {
    const r = inProgressGameFormSchema.safeParse({
      ...base,
      rows: [row(GUID_A, "first_out"), row(GUID_B, "first_out")],
    });
    expect(r.success).toBe(false);
  });
});

describe("updateGamePayloadSchema", () => {
  const p = (
    playerId: string,
    flags: Partial<{
      isDurak: boolean;
      isFirstOut: boolean;
      isLastOut: boolean;
      isGregCard: boolean;
      isJoeyOut: boolean;
    }>,
  ) => ({
    playerId,
    isDurak: false,
    isFirstOut: false,
    isLastOut: false,
    isGregCard: false,
    isJoeyOut: false,
    ...flags,
  });

  it("accepts a single participant with no outcome", () => {
    expect(
      updateGamePayloadSchema.safeParse({
        trumpSuit: null,
        deckCount: null,
        notes: null,
        participants: [p(GUID_A, {})],
      }).success,
    ).toBe(true);
  });

  it("accepts a first-out without a durak", () => {
    expect(
      updateGamePayloadSchema.safeParse({
        trumpSuit: "spades",
        deckCount: 1,
        notes: null,
        participants: [p(GUID_A, { isFirstOut: true }), p(GUID_B, {})],
      }).success,
    ).toBe(true);
  });

  it("requires at least one participant", () => {
    expect(
      updateGamePayloadSchema.safeParse({
        trumpSuit: null,
        deckCount: null,
        notes: null,
        participants: [],
      }).success,
    ).toBe(false);
  });

  it("lets the durak also hold the Greg card", () => {
    expect(
      updateGamePayloadSchema.safeParse({
        trumpSuit: null,
        deckCount: null,
        notes: null,
        participants: [
          p(GUID_A, { isDurak: true, isGregCard: true, isJoeyOut: false }),
        ],
      }).success,
    ).toBe(true);
  });

  it("accepts several Joey outs but not on the durak", () => {
    const parse = (participants: ReturnType<typeof p>[]) =>
      updateGamePayloadSchema.safeParse({
        trumpSuit: null,
        deckCount: null,
        notes: null,
        participants,
      }).success;

    expect(
      parse([
        p(GUID_A, { isFirstOut: true, isJoeyOut: true }),
        p(GUID_B, { isJoeyOut: true }),
      ]),
    ).toBe(true);
    expect(parse([p(GUID_A, { isDurak: true, isJoeyOut: true })])).toBe(false);
  });

  it("rejects two Greg card holders", () => {
    expect(
      updateGamePayloadSchema.safeParse({
        trumpSuit: null,
        deckCount: null,
        notes: null,
        participants: [
          p(GUID_A, { isGregCard: true, isJoeyOut: false }),
          p(GUID_B, { isGregCard: true, isJoeyOut: false }),
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects two duraks", () => {
    expect(
      updateGamePayloadSchema.safeParse({
        trumpSuit: null,
        deckCount: null,
        notes: null,
        participants: [
          p(GUID_A, { isDurak: true }),
          p(GUID_B, { isDurak: true }),
        ],
      }).success,
    ).toBe(false);
  });
});

describe("assignOutcome", () => {
  it("gives the tapped player the role", () => {
    expect(assignOutcome(["none", "none", "none"], 1, "durak")).toEqual([
      "none",
      "durak",
      "none",
    ]);
  });

  it("moves a role that another player already holds", () => {
    expect(assignOutcome(["durak", "first_out", "none"], 2, "durak")).toEqual([
      "none",
      "first_out",
      "durak",
    ]);
  });

  it("clears the role when the holder taps it again", () => {
    expect(assignOutcome(["durak", "none", "none"], 0, "durak")).toEqual([
      "none",
      "none",
      "none",
    ]);
  });

  it("replaces the player's previous role without touching other roles", () => {
    expect(
      assignOutcome(["first_out", "durak", "last_out"], 0, "last_out"),
    ).toEqual(["last_out", "durak", "none"]);
  });

  it("does not mutate its input", () => {
    const before: Outcome[] = ["durak", "none"];
    assignOutcome(before, 1, "durak");
    expect(before).toEqual(["durak", "none"]);
  });
});
