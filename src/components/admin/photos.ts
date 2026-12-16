"use client";

import { createClient } from "@/lib/supabase/client";
import { PRODUCT_PHOTOS_BUCKET } from "@/lib/env";

/** Which record the photos belong to: a phone (default) or an accessory. */
export type PhotoOwner = { table: "product_photos"; column: "product_id"; folder: "" } | { table: "accessory_photos"; column: "accessory_id"; folder: "accessories/" };
export const PHONE_PHOTOS: PhotoOwner = { table: "product_photos", column: "product_id", folder: "" };
export const ACCESSORY_PHOTOS: PhotoOwner = { table: "accessory_photos", column: "accessory_id", folder: "accessories/" };

export function photoPath(owner: PhotoOwner, ownerId: string): string {
  return `${owner.folder}${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
}

/** Uploads compressed photos and registers them (staff permissions apply). */
export async function uploadPhotos(owner: PhotoOwner, ownerId: string, blobs: Blob[], startOrder = 0): Promise<{ uploaded: number; failed: number }> {
  const supabase = createClient();
  let uploaded = 0;
  let failed = 0;
  for (const [i, blob] of blobs.entries()) {
    const path = photoPath(owner, ownerId);
    const { error } = await supabase.storage.from(PRODUCT_PHOTOS_BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
    if (error) {
      failed++;
      continue;
    }
    const { error: rowError } = await supabase.from(owner.table).insert({ [owner.column]: ownerId, path, sort_order: startOrder + i });
    if (rowError) {
      await supabase.storage.from(PRODUCT_PHOTOS_BUCKET).remove([path]);
      failed++;
    } else {
      uploaded++;
    }
  }
  return { uploaded, failed };
}

/** Uploads compressed photos for a phone. */
export function uploadProductPhotos(productId: string, blobs: Blob[], startOrder = 0) {
  return uploadPhotos(PHONE_PHOTOS, productId, blobs, startOrder);
}
