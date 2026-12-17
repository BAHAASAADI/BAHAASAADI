"use server";

import { revalidatePath } from "next/cache";
import { actionGuard, dbError, type ActionState } from "@/lib/admin/auth";
import { bool, str } from "@/lib/admin/form";

function refresh(id?: string) {
  revalidatePath("/admin/giveaways");
  if (id) revalidatePath(`/admin/giveaways/${id}`);
  revalidatePath("/", "layout");
}

/** Owners and managers: create or edit a giveaway. */
export async function saveGiveaway(_: ActionState, fd: FormData): Promise<ActionState> {
  const guard = await actionGuard("manager");
  if (!guard.ctx) return { ok: false, error: guard.error };
  const id = str(fd, "id");
  const endsOn = str(fd, "ends_on");
  const item = {
    title: str(fd, "title"),
    prize: str(fd, "prize"),
    details: str(fd, "details"),
    is_active: bool(fd, "is_active"),
    // The giveaway ends at the end of the chosen day (UTC).
    ends_at: endsOn && /^\d{4}-\d{2}-\d{2}$/.test(endsOn) ? `${endsOn}T23:59:59Z` : null,
  };
  if (!item.title || item.title.length < 3) return { ok: false, error: "Enter a title (at least 3 characters)." };
  if (!item.prize || item.prize.length < 2) return { ok: false, error: "Enter the prize." };
  if (!item.ends_at) return { ok: false, error: "Choose the last day of the giveaway." };

  if (id) {
    const { error } = await guard.ctx.supabase.from("giveaways").update(item).eq("id", id);
    if (error) return { ok: false, error: dbError(error) };
    refresh(id);
    return { ok: true, message: "Giveaway saved.", id };
  }
  const { data, error } = await guard.ctx.supabase.from("giveaways").insert(item).select("id").single();
  if (error || !data) return { ok: false, error: dbError(error) };
  refresh(data.id);
  return { ok: true, message: "Giveaway created.", id: data.id };
}

/** Owners and managers: draw a random winner among the entries (drawing again replaces the winner). */
export async function drawGiveawayWinner(_: ActionState, fd: FormData): Promise<ActionState> {
  const guard = await actionGuard("manager");
  if (!guard.ctx) return { ok: false, error: guard.error };
  const id = str(fd, "id");
  if (!id) return { ok: false, error: "Giveaway not found." };
  const { error } = await guard.ctx.supabase.rpc("pick_giveaway_winner", { p_giveaway: id });
  if (error) return { ok: false, error: dbError(error) };
  refresh(id);
  return { ok: true, message: "Winner drawn." };
}

/** Owners and managers: remove an entry (for example a duplicate or a request to be removed). */
export async function deleteGiveawayEntry(_: ActionState, fd: FormData): Promise<ActionState> {
  const guard = await actionGuard("manager");
  if (!guard.ctx) return { ok: false, error: guard.error };
  const entryId = str(fd, "entry_id");
  if (!entryId) return { ok: false, error: "Entry not found." };
  const { error } = await guard.ctx.supabase.from("giveaway_entries").delete().eq("id", entryId);
  if (error) return { ok: false, error: dbError(error) };
  refresh(str(fd, "id") ?? undefined);
  return { ok: true, message: "Entry removed." };
}
