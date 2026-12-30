"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { GROUP_COOKIE } from "@/lib/data/groups";
import { createClient } from "@/lib/supabase/server";
import { createGroupSchema } from "@/lib/validation/group";

// z.guid() (not z.uuid()): the DB's ids are valid 8-4-4-4-12 GUIDs but not all
// RFC-9562 version-conformant (e.g. seed ids like a0000000-…), which Zod 4's
// strict z.uuid() rejects. guid validates the shape without the version check.
const schema = z.object({ groupId: z.guid() });

/** One year, in seconds — how long the active-group cookie persists. */
const GROUP_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function setActiveGroupCookie(
  cookieStore: Awaited<ReturnType<typeof cookies>>,
  groupId: string,
) {
  cookieStore.set(GROUP_COOKIE, groupId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: GROUP_COOKIE_MAX_AGE,
  });
}

/**
 * Switch the active group. Stores the choice in a cookie that `getCurrentGroup`
 * reads. We verify membership here too (RLS: the group is only visible if the
 * user belongs to it) so a forged groupId can't be persisted.
 */
export async function switchGroup(formData: FormData) {
  const parsed = schema.safeParse({ groupId: formData.get("groupId") });
  if (!parsed.success) return;

  const supabase = await createClient();
  const { data: group } = await supabase
    .from("groups")
    .select("id")
    .eq("id", parsed.data.groupId)
    .maybeSingle();
  if (!group) return;

  const cookieStore = await cookies();
  setActiveGroupCookie(cookieStore, group.id);

  // Every page keys off the active group (home, /games, /stats, /players), so
  // purge the whole client Router Cache — otherwise the redirect below can land
  // on a *stale, prefetched* home rendered with the previous group's cookie,
  // making the switch look like it did nothing. Revalidate, then redirect so the
  // active group is re-read from a fresh request including the new cookie.
  revalidatePath("/", "layout");
  redirect("/");
}

export type CreateGroupState = { error: string | null };

/**
 * Create a new group (onboarding and the Manage group page). The `create_group`
 * RPC inserts the group, the owner membership, and the creator's player row;
 * we then make the new group active via the cookie so the user lands on its
 * home (a brand-new group has no games, so most-played wouldn't pick it).
 */
export async function createGroupAction(
  _prev: CreateGroupState,
  formData: FormData,
): Promise<CreateGroupState> {
  const parsed = createGroupSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    displayName: String(formData.get("display_name") ?? ""),
    timezone: String(formData.get("timezone") ?? ""),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, displayName, timezone } = parsed.data;

  const supabase = await createClient();
  const { data: group, error } = await supabase.rpc("create_group", {
    p_name: name,
    p_timezone: timezone || "UTC",
    p_display_name: displayName || undefined,
  });

  if (error) return { error: error.message };

  if (group) {
    const cookieStore = await cookies();
    setActiveGroupCookie(cookieStore, group.id);
  }

  // create_group succeeded; the user now has a group.
  redirect("/");
}
