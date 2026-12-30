import { describe, expect, it } from "vitest";

import { createGroupSchema, MAX_GROUP_NAME } from "./group";
import { MAX_PLAYER_NAME } from "./player";

const valid = { name: "Friday night", displayName: "", timezone: "UTC" };

describe("createGroupSchema", () => {
  it("trims and accepts a blank display name", () => {
    expect(createGroupSchema.parse({ ...valid, name: "  Cards  " })).toEqual({
      name: "Cards",
      displayName: "",
      timezone: "UTC",
    });
  });

  it("requires a group name", () => {
    const res = createGroupSchema.safeParse({ ...valid, name: "   " });
    expect(res.error?.issues[0].message).toBe("Group name is required.");
  });

  it("enforces the length limits", () => {
    const ok = {
      ...valid,
      name: "a".repeat(MAX_GROUP_NAME),
      displayName: "a".repeat(MAX_PLAYER_NAME),
    };
    expect(createGroupSchema.safeParse(ok).success).toBe(true);
    for (const over of [
      { name: ok.name + "a" },
      { displayName: ok.displayName + "a" },
      { timezone: "a".repeat(65) },
    ]) {
      expect(createGroupSchema.safeParse({ ...ok, ...over }).success).toBe(
        false,
      );
    }
  });
});
