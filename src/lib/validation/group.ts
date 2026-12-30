import { z } from "zod";

import { MAX_PLAYER_NAME } from "./player";

/** Mirrored by the groups_name_length CHECK constraint. */
export const MAX_GROUP_NAME = 60;

/** Create a group. A blank display name lets the RPC pick its default. */
export const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Group name is required.")
    .max(
      MAX_GROUP_NAME,
      `Group name must be ${MAX_GROUP_NAME} characters or fewer.`,
    ),
  displayName: z
    .string()
    .trim()
    .max(
      MAX_PLAYER_NAME,
      `Name must be ${MAX_PLAYER_NAME} characters or fewer.`,
    ),
  timezone: z.string().trim().max(64, "Invalid timezone."),
});
