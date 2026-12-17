"use client";

import { useState } from "react";
import { Check, Gift } from "lucide-react";
import { enterGiveawayAction } from "@/app/[locale]/actions";
import { validPhone } from "@/components/site/request-dialog";
import { Button, Field, Input, Notice, Spinner } from "@/components/ui";
import type { Dictionary } from "@/lib/i18n";

/** Name, WhatsApp number, optional username and consent: one entry per number. */
export function GiveawayForm({ giveawayId, locale, labels }: { giveawayId: string; locale: string; labels: Dictionary["giveaway"] }) {
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [handle, setHandle] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done" | "already">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2 || !validPhone(whatsapp) || !consent) {
      setError(labels.error);
      return;
    }
    setError(null);
    setState("sending");
    const result = await enterGiveawayAction({ giveaway_id: giveawayId, name: name.trim(), whatsapp: whatsapp.trim(), social_handle: handle.trim(), consent, locale });
    if (!result.ok) {
      setState("idle");
      setError(/ended/i.test(result.error) ? labels.ended : labels.error);
      return;
    }
    setState(result.already ? "already" : "done");
  }

  if (state === "done" || state === "already") {
    return (
      <div className="text-center" data-testid="giveaway-done">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-white bg-white/[0.12] text-white btn-glow">
          <Check className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="text-sheen mt-5 text-2xl font-bold">{state === "done" ? labels.doneTitle : labels.already}</p>
        {state === "done" ? <p className="mt-2 text-grey">{labels.doneLead}</p> : null}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={labels.name} htmlFor="gw-name">
          <Input id="gw-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </Field>
        <Field label={labels.whatsapp} htmlFor="gw-whatsapp">
          <Input id="gw-whatsapp" type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} autoComplete="tel" required dir="ltr" placeholder="+213 …" />
        </Field>
      </div>
      <Field label={labels.handle} htmlFor="gw-handle" hint={labels.handleHint}>
        <Input id="gw-handle" value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={60} dir="ltr" placeholder="@…" />
      </Field>
      <label className="flex items-start gap-3 text-sm leading-relaxed">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-white" id="gw-consent" />
        <span>{labels.consent}</span>
      </label>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" variant="primary" size="lg" disabled={state === "sending"} className="exchange-cta w-full">
        {state === "sending" ? <Spinner /> : <Gift className="h-5 w-5" aria-hidden="true" />}
        {state === "sending" ? labels.entering : labels.enter}
      </Button>
      <p className="text-xs leading-relaxed text-muted">{labels.rules}</p>
    </form>
  );
}
