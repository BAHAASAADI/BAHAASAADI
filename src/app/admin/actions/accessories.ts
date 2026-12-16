"use server";

import { revalidatePath } from "next/cache";
import { actionGuard, dbError, type ActionState } from "@/lib/admin/auth";
import { bool, int, num, str } from "@/lib/admin/form";
import { PRODUCT_PHOTOS_BUCKET } from "@/lib/env";
import { ACCESSORY_CATEGORIES, type AccessoryCategory } from "@/lib/types";

function refresh(id?: string) {
  revalidatePath("/admin", "layout");
  if (id) revalidatePath(`/admin/accessories/${id}`);
}

/** Creates or updates an accessory. Price changes are refused by the database for staff. */
export async function saveAccessory(_: ActionState, fd: FormData): Promise<ActionState> {
  const guard = await actionGuard("staff");
  if (!guard.ctx) return { ok: false, error: guard.error };
  const { supabase } = guard.ctx;

  const id = str(fd, "id");
  const category = (str(fd, "category") ?? "other") as AccessoryCategory;
  const price = num(fd, "price");
  const offer = num(fd, "offer_price");
  const stock = int(fd, "stock");
  const item = {
    name: str(fd, "name"),
    category,
    compatible_with: str(fd, "compatible_with"),
    color: str(fd, "color"),
    is_new: str(fd, "is_new") !== "used",
    description: str(fd, "description"),
    price,
    offer_price: offer,
    currency: str(fd, "currency"),
    shop_id: str(fd, "shop_id"),
    is_published: bool(fd, "is_published"),
  };

  if (!item.name) return { ok: false, error: "Enter the accessory's name." };
  if (!ACCESSORY_CATEGORIES.includes(category)) return { ok: false, error: "Choose a category." };
  if (price == null || price < 0) return { ok: false, error: "Enter a valid selling price." };
  if (offer != null && (offer < 0 || offer >= price)) return { ok: false, error: "The offer price must be lower than the selling price." };
  if (!item.currency) return { ok: false, error: "Choose the currency." };
  if (!item.shop_id) return { ok: false, error: "Choose the shop." };

  if (id) {
    const { error } = await supabase.from("accessories").update(item).eq("id", id);
    if (error) return { ok: false, error: dbError(error) };
    refresh(id);
    return { ok: true, message: "Accessory saved.", id };
  }

  if (stock == null || stock < 0) return { ok: false, error: "Enter how many pieces are in stock (0 or more)." };
  const { data, error } = await supabase.from("accessories").insert({ ...item, stock }).select("id").single();
  if (error || !data) return { ok: false, error: dbError(error) };
  refresh(data.id);
  return { ok: true, message: "Accessory added.", id: data.id };
}

/** Adds pieces to stock (delivery) or removes them (damaged, lost, counted wrong). Not a sale. */
export async function adjustAccessoryStock(_: ActionState, fd: FormData): Promise<ActionState> {
  const guard = await actionGuard("staff");
  if (!guard.ctx) return { ok: false, error: guard.error };
  const { supabase } = guard.ctx;
  const id = str(fd, "id");
  const change = int(fd, "change");
  if (!id) return { ok: false, error: "Accessory not found." };
  if (!change) return { ok: false, error: "Enter how many pieces to add (for example 5) or remove (for example -2)." };

  const { data: current, error: readError } = await supabase.from("accessories").select("stock").eq("id", id).maybeSingle();
  if (readError || !current) return { ok: false, error: dbError(readError) };
  const next = current.stock + change;
  if (next < 0) return { ok: false, error: `Only ${current.stock} in stock: you cannot remove ${-change}.` };
  // Only update if nobody changed the stock in the meantime (e.g. a sale at the same time).
  const { data: updated, error } = await supabase.from("accessories").update({ stock: next }).eq("id", id).eq("stock", current.stock).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!updated?.length) return { ok: false, error: "The stock changed in the meantime. Please check the number and try again." };
  refresh(id);
  return { ok: true, message: change > 0 ? `${change} added to stock (now ${next}).` : `${-change} removed from stock (now ${next}).` };
}

/** Records a sale: lowers the stock and keeps the sale for the accounts. */
export async function sellAccessory(_: ActionState, fd: FormData): Promise<ActionState> {
  const guard = await actionGuard("staff");
  if (!guard.ctx) return { ok: false, error: guard.error };
  const { supabase } = guard.ctx;
  const id = str(fd, "id");
  const quantity = int(fd, "quantity") ?? 1;
  const unitPrice = num(fd, "unit_price");
  if (!id) return { ok: false, error: "Accessory not found." };
  if (quantity < 1) return { ok: false, error: "Sell at least 1 piece." };
  if (unitPrice != null && unitPrice < 0) return { ok: false, error: "The price cannot be negative." };

  const { error } = await supabase.rpc("sell_accessory", {
    p_accessory: id,
    p_quantity: quantity,
    p_unit_price: unitPrice,
    p_customer_name: str(fd, "customer_name"),
    p_customer_phone: str(fd, "customer_phone"),
    p_notes: str(fd, "notes"),
  });
  if (error) return { ok: false, error: dbError(error) };
  refresh(id);
  return { ok: true, message: quantity === 1 ? "Sale recorded." : `Sale of ${quantity} pieces recorded.` };
}

/** Owners and managers: cancels a sale and puts the pieces back in stock. */
export async function reverseAccessorySale(_: ActionState, fd: FormData): Promise<ActionState> {
  const guard = await actionGuard("manager");
  if (!guard.ctx) return { ok: false, error: guard.error };
  const saleId = str(fd, "sale_id");
  if (!saleId) return { ok: false, error: "Sale not found." };
  const { error } = await guard.ctx.supabase.rpc("reverse_accessory_sale", { p_sale: saleId });
  if (error) return { ok: false, error: dbError(error) };
  refresh(str(fd, "id") ?? undefined);
  return { ok: true, message: "Sale reversed and stock restored." };
}

/** Owners and managers: deletes an accessory and its photos (its past sales are kept). */
export async function deleteAccessory(_: ActionState, fd: FormData): Promise<ActionState> {
  const guard = await actionGuard("manager");
  if (!guard.ctx) return { ok: false, error: guard.error };
  const { supabase } = guard.ctx;
  const id = str(fd, "id");
  if (!id) return { ok: false, error: "Accessory not found." };
  const { data: photos } = await supabase.from("accessory_photos").select("path").eq("accessory_id", id);
  const { error } = await supabase.from("accessories").delete().eq("id", id);
  if (error) return { ok: false, error: dbError(error) };
  if (photos?.length) await supabase.storage.from(PRODUCT_PHOTOS_BUCKET).remove(photos.map((p) => p.path));
  refresh();
  return { ok: true, message: "Accessory deleted." };
}
