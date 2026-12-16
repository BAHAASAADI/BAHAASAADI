"use client";

import { saveAccessory } from "@/app/admin/actions/accessories";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { ACCESSORY_CATEGORIES, type Accessory, type AccessoryCategory, type Currency, type Shop } from "@/lib/types";

export const ACCESSORY_CATEGORY_LABEL: Record<AccessoryCategory, string> = {
  case: "Case",
  screen_protector: "Screen protector",
  charger: "Charger",
  cable: "Cable",
  audio: "Audio (AirPods, earphones)",
  watch: "Apple Watch accessory",
  other: "Other",
};

/** Add or edit an accessory. Staff can edit everything except prices once it exists. */
export function AccessoryForm({
  accessory,
  shops,
  currencies,
  mainCurrency,
  canEditPrices,
}: {
  accessory?: Accessory;
  shops: Shop[];
  currencies: Currency[];
  mainCurrency: string;
  canEditPrices: boolean;
}) {
  const priceLocked = !!accessory && !canEditPrices;
  const activeShops = shops.filter((s) => s.is_active || s.id === accessory?.shop_id);
  const activeCurrencies = currencies.filter((c) => c.is_active || c.code === accessory?.currency);
  return (
    <ActionForm action={saveAccessory} redirectTo={accessory ? undefined : (s) => `/admin/accessories/${s.id}?created=1`} className="space-y-6">
      {accessory ? <input type="hidden" name="id" value={accessory.id} /> : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" htmlFor="name" hint="What customers see, e.g. “MagSafe silicone case” or “20W USB-C charger”.">
          <Input id="name" name="name" required maxLength={120} defaultValue={accessory?.name ?? ""} />
        </Field>
        <Field label="Category" htmlFor="category">
          <Select id="category" name="category" defaultValue={accessory?.category ?? "case"}>
            {ACCESSORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {ACCESSORY_CATEGORY_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Fits" htmlFor="compatible_with" hint="Optional, e.g. “iPhone 15 Pro, 15 Pro Max” or “All iPhones with USB-C”.">
          <Input id="compatible_with" name="compatible_with" maxLength={200} defaultValue={accessory?.compatible_with ?? ""} />
        </Field>
        <Field label="Colour" htmlFor="color" hint="Optional.">
          <Input id="color" name="color" maxLength={60} defaultValue={accessory?.color ?? ""} />
        </Field>
        <Field label="Condition" htmlFor="is_new">
          <Select id="is_new" name="is_new" defaultValue={accessory && !accessory.is_new ? "used" : "new"}>
            <option value="new">New</option>
            <option value="used">Used</option>
          </Select>
        </Field>
        <Field label="Shop" htmlFor="shop_id">
          <Select id="shop_id" name="shop_id" defaultValue={accessory?.shop_id ?? activeShops[0]?.id ?? ""} required>
            {activeShops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.city ? `${s.name} — ${s.city}` : s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Selling price" htmlFor="price" hint={priceLocked ? "Only owners and managers can change prices." : undefined}>
          <Input id="price" name="price" type="number" min={0} step="0.01" inputMode="decimal" required defaultValue={accessory?.price ?? ""} readOnly={priceLocked} />
        </Field>
        <Field label="Offer price" htmlFor="offer_price" hint="Optional, lower than the selling price.">
          <Input id="offer_price" name="offer_price" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={accessory?.offer_price ?? ""} readOnly={priceLocked} />
        </Field>
        <Field label="Currency" htmlFor="currency">
          {priceLocked ? <input type="hidden" name="currency" value={accessory?.currency ?? mainCurrency} /> : null}
          <Select id="currency" name={priceLocked ? "currency_display" : "currency"} defaultValue={accessory?.currency ?? mainCurrency} disabled={priceLocked}>
            {activeCurrencies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </Select>
        </Field>
        {accessory ? null : (
          <Field label="Pieces in stock" htmlFor="stock" hint="How many you have now. Later, use “Adjust stock” and “Record sale”.">
            <Input id="stock" name="stock" type="number" min={0} step={1} inputMode="numeric" required defaultValue={1} />
          </Field>
        )}
      </div>
      <Field label="Description" htmlFor="description" hint="Optional: material, what's in the box, warranty from the shop…">
        <Textarea id="description" name="description" maxLength={2000} defaultValue={accessory?.description ?? ""} />
      </Field>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="is_published" defaultChecked={accessory?.is_published ?? true} className="h-4 w-4 accent-white" />
        Show on the website (only while in stock)
      </label>
      <SubmitButton size="lg">{accessory ? "Save accessory" : "Add accessory"}</SubmitButton>
    </ActionForm>
  );
}
