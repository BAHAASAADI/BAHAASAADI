"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Check } from "lucide-react";
import { WhatsAppIcon } from "@/components/brand";
import { validPhone } from "@/components/site/request-dialog";
import { Button, buttonClass, Field, Input, Notice, Select, Spinner } from "@/components/ui";
import { submitExchangeAction } from "@/app/[locale]/actions";
import { convert, formatMoney, type RateTable } from "@/lib/currency";
import { formatStorage, whatsappLink } from "@/lib/format";
import { t, type Dictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { CONDITIONS, FUNCTION_KEYS, PART_KEYS, type DeviceCondition, type EstimateResult, type IphoneModel } from "@/lib/types";

/** A phone in stock that can be chosen, already prepared on the server. */
export interface ExchangeOption {
  id: string;
  inventoryId: string;
  title: string; // "iPhone 15 Pro Max 256GB"
  color: string;
  battery: number | null;
  condition: DeviceCondition;
  price: number; // offer price when there is one
  currency: string;
  photo: string | null;
  shopWhatsapp: string | null;
}

type YesNo = "yes" | "no" | "unsure" | null;

interface Props {
  locale: string;
  intl: string;
  dict: Pick<Dictionary, "exchange" | "conditions" | "conditionHelp">;
  models: IphoneModel[];
  options: ExchangeOption[];
  initialWant: string | null;
  rates: RateTable;
  mainCurrency: string;
  whatsappNumber: string | null;
}

const choice = (on: boolean) =>
  `rounded-2xl border px-4 py-3 text-start text-sm transition-[border-color,background-color,box-shadow] duration-300 ${
    on
      ? "border-white bg-white/[0.12] text-white shadow-[0_0_28px_-6px_rgb(var(--glow)/0.6)]"
      : "border-white/15 bg-[linear-gradient(180deg,var(--surface-a),var(--surface-b))] text-white shadow-[0_0_18px_-8px_rgba(255,255,255,0.35)] hover:border-white/50"
  }`;

/**
 * Exchange: the phone the visitor has (valued with the shop's buying prices,
 * exactly as the sell calculator does) against a phone in stock, and the
 * difference to pay. The database recomputes everything when the request is sent.
 */
export function ExchangeCalculator({ locale, intl, dict, models, options, initialWant, rates, mainCurrency, whatsappNumber }: Props) {
  const x = dict.exchange;
  const [modelId, setModelId] = useState("");
  const [storage, setStorage] = useState<number | null>(null);
  const [condition, setCondition] = useState<DeviceCondition | null>(null);
  const [battery, setBattery] = useState("");
  const [works, setWorks] = useState<YesNo>(null);
  const [original, setOriginal] = useState<YesNo>(null);
  const [wantId, setWantId] = useState<string | null>(options.some((o) => o.id === initialWant) ? initialWant : null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string } | null>(null);
  const [estimate, setEstimate] = useState<{ key: string; result: EstimateResult | null } | null>(null);

  const model = models.find((m) => m.id === modelId);
  const wanted = options.find((o) => o.id === wantId) ?? null;
  const batteryValue = battery.trim() === "" ? null : Math.max(0, Math.min(100, Math.round(Number(battery))));
  const complete = !!model && !!storage && !!condition && batteryValue != null && Number.isFinite(batteryValue) && works != null && original != null;

  // The same answers the sell calculator would send, so both give the same value.
  const payload = useMemo(() => {
    if (!complete || !model || !storage || !condition || batteryValue == null) return null;
    return {
      model_id: model.id,
      storage_gb: storage,
      condition,
      battery_health: batteryValue,
      functional: Object.fromEntries(FUNCTION_KEYS.map((k) => [k, true])),
      water_damage: false,
      other_defects: works === "no" ? x.defectsNote : "",
      parts: Object.fromEntries(PART_KEYS.map((k) => [k, original === "yes" ? "original" : original === "unsure" ? "unknown" : "original"])),
      other_replaced: original === "no" ? x.partsNote : "",
    };
  }, [complete, model, storage, condition, batteryValue, works, original, x.defectsNote, x.partsNote]);
  const payloadKey = payload ? JSON.stringify(payload) : "";

  useEffect(() => {
    if (!payload) return;
    let live = true;
    const timer = setTimeout(async () => {
      const { data, error: rpcError } = await createClient().rpc("estimate_trade_in", { p: payload });
      if (live) setEstimate({ key: payloadKey, result: rpcError ? null : (data as EstimateResult) });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [payload, payloadKey]);

  const current = estimate && estimate.key === payloadKey ? estimate.result : null;
  const estimating = !!payload && (!estimate || estimate.key !== payloadKey);
  const value = current?.available && current.estimate != null ? Number(current.estimate) : null;
  const wantedMain = wanted ? (convert(wanted.price, wanted.currency, mainCurrency, rates) ?? (wanted.currency === mainCurrency ? wanted.price : null)) : null;
  const difference = value != null && wantedMain != null ? wantedMain - value : null;
  const needsCheck = works === "no" || original !== "yes";
  const money = (n: number, c = mainCurrency) => formatMoney(Math.round(n), c, intl, 0);

  const haveText = model && storage ? `${model.name} ${formatStorage(storage)}${condition ? ` · ${dict.conditions[condition]}` : ""}${batteryValue != null ? ` · ${batteryValue}%` : ""}` : "";
  const differenceText = difference == null ? x.offerLater : difference >= 0 ? money(difference) : `${x.weOwe} ${money(-difference)}`;
  const wa = whatsappLink(
    wanted?.shopWhatsapp || whatsappNumber,
    t(x.whatsappMessage, {
      have: haveText || "—",
      want: wanted ? `${wanted.title} · ${wanted.color} (${wanted.inventoryId})` : "—",
      difference: payload && wanted ? differenceText : "—",
    }) + (done ? `\nRef: ${done.reference}` : ""),
  );

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!payload || !wanted) return;
    if (name.trim().length < 2 || !validPhone(phone)) {
      setError(x.error);
      return;
    }
    setError(null);
    setSending(true);
    const result = await submitExchangeAction({ ...payload, wanted_product_id: wanted.id, name: name.trim(), phone: phone.trim(), locale });
    setSending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDone({ reference: result.reference });
  }

  if (done) {
    return (
      <section className="surface stage light-top mx-auto max-w-2xl rounded-[var(--radius-card)] p-8 text-center sm:p-12" data-testid="exchange-done">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-white bg-white/[0.12] text-white btn-glow">
          <Check className="h-7 w-7" aria-hidden="true" />
        </span>
        <h2 className="text-sheen mt-6 text-3xl font-semibold">{x.successTitle}</h2>
        <p className="mx-auto mt-3 max-w-md text-grey">{t(x.successLead, { ref: done.reference })}</p>
        {wa ? (
          <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "lg", "mt-8")}>
            <WhatsAppIcon className="h-5 w-5" /> {x.whatsapp}
          </a>
        ) : null}
      </section>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="space-y-8">
        {/* 1. The phone you have */}
        <section className="surface rounded-[var(--radius-card)] p-6 sm:p-8" aria-labelledby="have-title">
          <h2 id="have-title" className="text-sheen flex items-center gap-3 text-2xl font-bold">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/30 text-sm">1</span>
            {x.haveTitle}
          </h2>
          <div className="mt-6 space-y-6">
            <Field label={x.model} htmlFor="ex-model">
              <Select
                id="ex-model"
                value={modelId}
                onChange={(e) => {
                  setModelId(e.target.value);
                  setStorage(null);
                }}
              >
                <option value="">{x.chooseModel}</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </Field>
            {model ? (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-[0.14em] text-grey">{x.storage}</p>
                <div className="flex flex-wrap gap-2">
                  {model.storages.map((s) => (
                    <button key={s} type="button" className={choice(storage === s)} onClick={() => setStorage(s)} aria-pressed={storage === s}>
                      {formatStorage(s)}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-[0.14em] text-grey">{x.condition}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {CONDITIONS.map((c) => (
                  <button key={c} type="button" className={choice(condition === c)} onClick={() => setCondition(c)} aria-pressed={condition === c}>
                    <span className="block font-medium">{dict.conditions[c]}</span>
                    <span className={`mt-0.5 block text-xs ${condition === c ? "text-white/80" : "text-grey"}`}>{dict.conditionHelp[c]}</span>
                  </button>
                ))}
              </div>
            </div>
            <Field label={x.battery} htmlFor="ex-battery" hint={x.batteryHint}>
              <Input id="ex-battery" type="number" min={0} max={100} inputMode="numeric" value={battery} onChange={(e) => setBattery(e.target.value)} className="max-w-40" />
            </Field>
            <fieldset>
              <legend className="mb-1 text-xs font-medium uppercase tracking-[0.14em] text-grey">{x.works}</legend>
              <p className="mb-2 text-xs text-muted">{x.worksHelp}</p>
              <div className="flex flex-wrap gap-2">
                {(["yes", "no"] as const).map((v) => (
                  <button key={v} type="button" className={choice(works === v)} onClick={() => setWorks(v)} aria-pressed={works === v}>
                    {x[v]}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-xs font-medium uppercase tracking-[0.14em] text-grey">{x.parts}</legend>
              <div className="flex flex-wrap gap-2">
                {(["yes", "no", "unsure"] as const).map((v) => (
                  <button key={v} type="button" className={choice(original === v)} onClick={() => setOriginal(v)} aria-pressed={original === v}>
                    {v === "unsure" ? x.notSure : x[v]}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        </section>

        {/* 2. The phone you want */}
        <section className="surface rounded-[var(--radius-card)] p-6 sm:p-8" aria-labelledby="want-title">
          <h2 id="want-title" className="text-sheen flex items-center gap-3 text-2xl font-bold">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/30 text-sm">2</span>
            {x.wantTitle}
          </h2>
          {options.length ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {options.map((o) => {
                const on = o.id === wantId;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setWantId(o.id)}
                    aria-pressed={on}
                    className={`${choice(on)} flex items-center gap-3 p-3`}
                    data-testid="exchange-option"
                    data-inventory-id={o.inventoryId}
                  >
                    <span className="product-stage relative h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                      {o.photo ? <Image src={o.photo} alt="" fill sizes="64px" className="object-cover" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{o.title}</span>
                      <span className={`block text-xs ${on ? "text-white/80" : "text-grey"}`}>
                        {[o.color, dict.conditions[o.condition], o.battery != null ? `${o.battery}%` : null].filter(Boolean).join(" · ")}
                      </span>
                      <span className="mt-1 block font-semibold" dir="ltr">
                        {money(o.price, o.currency)}
                      </span>
                    </span>
                    {on ? <span className="sr-only">{x.selected}</span> : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-6 text-grey">{x.noneInStock}</p>
          )}
        </section>

        {/* 3. Details */}
        {payload && wanted ? (
          <form onSubmit={send} className="surface rounded-[var(--radius-card)] p-6 sm:p-8" noValidate>
            <h2 className="text-sheen flex items-center gap-3 text-2xl font-bold">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/30 text-sm">3</span>
              {x.detailsTitle}
            </h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Field label={x.name} htmlFor="ex-name">
                <Input id="ex-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
              </Field>
              <Field label={x.phone} htmlFor="ex-phone">
                <Input id="ex-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required dir="ltr" />
              </Field>
            </div>
            {error ? (
              <div className="mt-4">
                <Notice tone="error">{error}</Notice>
              </div>
            ) : null}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button type="submit" variant="primary" size="lg" disabled={sending} className="sm:flex-1">
                {sending ? <Spinner /> : <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />}
                {sending ? x.sending : x.send}
              </Button>
              {wa ? (
                <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "lg", "sm:flex-1")}>
                  <WhatsAppIcon className="h-5 w-5" /> {x.whatsapp}
                </a>
              ) : null}
            </div>
          </form>
        ) : null}
      </div>

      {/* Summary: the difference, lit */}
      <aside className="exchange-summary surface rounded-[var(--radius-card)] p-6 sm:p-7 lg:sticky lg:top-24" aria-live="polite" data-testid="exchange-summary">
        <dl className="space-y-4 text-sm">
          <div className="flex items-start justify-between gap-4">
            <dt className="text-grey">{x.yourPhone}</dt>
            <dd className="text-end">
              <span className="block text-white">{haveText || "—"}</span>
              <span className="mt-1 block font-semibold" dir="ltr" data-testid="exchange-value">
                {!payload ? "—" : estimating ? <Spinner /> : value != null ? `${needsCheck ? `${x.upTo} ` : ""}${money(value)}` : x.offerLater}
              </span>
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4 border-t border-white/10 pt-4">
            <dt className="text-grey">{x.wantedPhone}</dt>
            <dd className="text-end">
              <span className="block text-white">{wanted ? `${wanted.title} · ${wanted.color}` : "—"}</span>
              <span className="mt-1 block font-semibold" dir="ltr">
                {wanted ? money(wanted.price, wanted.currency) : "—"}
              </span>
            </dd>
          </div>
        </dl>
        <div className="mt-6 rounded-2xl border border-white/20 bg-white/[0.04] p-5 text-center shadow-[0_0_40px_-12px_rgba(255,255,255,0.45)]">
          <p className="text-xs uppercase tracking-[0.18em] text-grey">{difference != null && difference < 0 ? x.weOwe : x.difference}</p>
          <p className="text-sheen mt-2 font-display text-4xl font-bold" dir="ltr" data-testid="exchange-difference">
            {!payload || !wanted ? "—" : estimating ? "…" : difference == null ? x.offerLater : money(Math.abs(difference))}
          </p>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-muted">{!payload || !wanted ? x.completeFirst : needsCheck ? x.checkNote : x.disclaimer}</p>
      </aside>
    </div>
  );
}
