import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExchangeCalculator, type ExchangeOption } from "@/components/sell/exchange-calculator";
import { PageHero } from "@/components/site/page-hero";
import { getProducts, getSellContext, getSiteContext } from "@/lib/data/public";
import { publicPhotoUrl } from "@/lib/env";
import { formatStorage } from "@/lib/format";
import { getDictionary, intlLocale, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dict = getDictionary(locale);
  return { title: dict.exchange.title, description: dict.exchange.lead, alternates: { canonical: `/${locale}/exchange` } };
}

export default async function ExchangePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ want?: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const { want } = await searchParams;
  const [ctx, sell, products] = await Promise.all([getSiteContext(), getSellContext(), getProducts({})]);

  // Only phones that can be exchanged now (reserved phones are being held for someone).
  const options: ExchangeOption[] = products
    .filter((p) => p.status === "available")
    .map((p) => ({
      id: p.id,
      inventoryId: p.inventory_id,
      title: `${p.model?.name ?? "iPhone"} ${formatStorage(p.storage_gb)}`,
      color: p.color,
      battery: p.battery_health,
      condition: p.condition,
      price: Number(p.offer_price ?? p.price),
      currency: p.currency,
      photo: p.photos[0] ? publicPhotoUrl(p.photos[0].path) : null,
      shopWhatsapp: p.shop?.whatsapp ?? null,
    }));
  const initialWant = products.find((p) => p.inventory_id === want)?.id ?? null;

  return (
    <>
      <PageHero eyebrow={dict.exchange.eyebrow} title={dict.exchange.title} lead={dict.exchange.lead} />
      <div className="container-page pb-10">
        {ctx.configured ? (
          <ExchangeCalculator
            locale={locale}
            intl={intlLocale[locale]}
            dict={{ exchange: dict.exchange, conditions: dict.conditions, conditionHelp: dict.conditionHelp }}
            models={sell.models}
            options={options}
            initialWant={initialWant}
            rates={ctx.rates}
            mainCurrency={ctx.settings?.main_currency ?? ctx.displayCurrency}
            whatsappNumber={ctx.whatsappNumber}
          />
        ) : (
          <p className="surface rounded-[var(--radius-card)] p-8 text-grey">{dict.common.notConfigured}</p>
        )}
      </div>
    </>
  );
}
