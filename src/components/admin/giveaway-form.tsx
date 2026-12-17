"use client";

import { saveGiveaway } from "@/app/admin/actions/giveaways";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import { Field, Input, Textarea } from "@/components/ui";
import type { Giveaway } from "@/lib/types";

/** Create or edit a giveaway (owners and managers). */
export function GiveawayForm({ giveaway }: { giveaway?: Giveaway }) {
  return (
    <ActionForm action={saveGiveaway} redirectTo={giveaway ? undefined : (s) => `/admin/giveaways/${s.id}`} className="space-y-5">
      {giveaway ? <input type="hidden" name="id" value={giveaway.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" htmlFor="title" hint="Shown as the page title, e.g. “Win AirPods Pro”.">
          <Input id="title" name="title" required maxLength={120} defaultValue={giveaway?.title ?? ""} />
        </Field>
        <Field label="Prize" htmlFor="prize">
          <Input id="prize" name="prize" required maxLength={200} defaultValue={giveaway?.prize ?? ""} />
        </Field>
        <Field label="Last day" htmlFor="ends_on" hint="Entries close at the end of this day.">
          <Input id="ends_on" name="ends_on" type="date" required defaultValue={giveaway ? giveaway.ends_at.slice(0, 10) : ""} />
        </Field>
      </div>
      <Field label="Details (optional)" htmlFor="details" hint="Rules, how the winner collects the prize… Write it in the language(s) your customers use.">
        <Textarea id="details" name="details" maxLength={3000} defaultValue={giveaway?.details ?? ""} />
      </Field>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="is_active" defaultChecked={giveaway?.is_active ?? true} className="h-4 w-4 accent-white" />
        Show on the website (until the last day)
      </label>
      <SubmitButton size="lg">{giveaway ? "Save giveaway" : "Create giveaway"}</SubmitButton>
    </ActionForm>
  );
}
