import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WhatsAppIcon } from "@/components/brand";
import { PageHero } from "@/components/site/page-hero";
import { PriceTag } from "@/components/site/product-card";
import { Badge, buttonClass } from "@/components/ui";
import { formatMoney } from "@/lib/currency";
import { getAccessories, getSiteContext } from "@/lib/data/public";
import { publicPhotoUrl } from "@/lib/env";
import { whatsappLink } from "@/lib/format";
import { getDictionary, intlLocale, isLocale, t } from "@/lib/i18n";
import { ACCESSORY_CATEGORIES, type AccessoryCategory } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dict = getDictionary(locale);
  return { title: dict.accessories.title, description: dict.accessories.lead, alternates: { canonical: `/${locale}/accessories` } };
}

export default async function AccessoriesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ category?: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const a = dict.accessories;
  const { category } = await searchParams;
  const [ctx, all] = await Promise.all([getSiteContext(), getAccessories()]);
  const present = ACCESSORY_CATEGORIES.filter((c) => all.some((x) => x.category === c));
  const active = category && present.includes(category as AccessoryCategory) ? (category as AccessoryCategory) : null;
  const items = active ? all.filter((x) => x.category === active) : all;
  const generalWa = whatsappLink(ctx.whatsappNumber, dict.whatsapp.general);

  return (
    <>
      <PageHero eyebrow={dict.common.slogan} title={a.title} lead={a.lead} />
      <div className="container-page pb-10">
        {present.length > 1 ? (
          <nav aria-label={a.title} className="mb-8 flex flex-wrap gap-2">
            {[null, ...present].map((c) => {
              const on = c === active;
              return (
                <Link
                  key={c ?? "all"}
                  href={c ? `/${locale}/accessories?category=${c}` : `/${locale}/accessories`}
                  aria-current={on ? "page" : undefined}
                  className={`rounded-full border px-4 py-2 text-sm transition-[border-color,box-shadow,background-color] duration-300 ${
                    on ? "border-white bg-white/[0.12] text-white shadow-[0_0_22px_-6px_rgba(255,255,255,0.6)]" : "border-white/15 bg-white/[0.03] text-grey hover:border-white/50 hover:text-white"
                  }`}
                >
                  {c ? a.categories[c] : a.all}
                </Link>
              );
            })}
          </nav>
        ) : null}

        {items.length ? (
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((item, i) => {
              const cover = item.photos[0];
              const price = formatMoney(Number(item.offer_price ?? item.price), item.currency, intlLocale[locale]);
              const wa = whatsappLink(
                item.shop?.whatsapp || ctx.whatsappNumber,
                t(a.whatsapp, { name: item.name, fits: item.compatible_with ? ` (${item.compatible_with})` : "", price }),
              );
              const stockLabel = item.stock === 1 ? a.lastOne : item.stock <= 3 ? t(a.fewLeft, { count: item.stock }) : a.inStock;
              return (
                <article
                  key={item.id}
                  className="surface surface-interactive flex flex-col overflow-hidden rounded-[var(--radius-card)]"
                  data-reveal
                  style={{ ["--reveal-delay" as string]: `${(i % 4) * 70}ms` }}
                  data-testid="accessory-card"
                >
                  <div className="product-stage relative aspect-square overflow-hidden">
                    {cover ? (
                      <Image
                        src={publicPhotoUrl(cover.path)}
                        alt={item.name}
                        fill
                        priority={i < 2}
                        sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                        <span className="text-sheen font-display text-xl font-semibold">{item.name}</span>
                        <span className="text-xs text-muted">{a.photoSoon}</span>
                      </div>
                    )}
                    <div className="absolute start-3 top-3 flex flex-wrap gap-2">
                      <Badge tone={item.stock <= 3 ? "solid" : "outline"}>{stockLabel}</Badge>
                      {item.offer_price != null ? <Badge>{dict.common.offer}</Badge> : null}
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col gap-3 border-t border-white/[0.07] p-5">
                    <div>
                      <p className="text-xs uppercase tracking-[0.14em] text-grey">{a.categories[item.category]}</p>
                      <h2 className="mt-1 text-lg font-semibold leading-snug">{item.name}</h2>
                      <p className="mt-1 text-sm text-grey">
                        {[item.compatible_with ? `${a.fits}: ${item.compatible_with}` : null, item.color, item.is_new ? a.new : a.used].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {item.description ? <p className="line-clamp-3 text-sm leading-relaxed text-grey">{item.description}</p> : null}
                    <div className="mt-auto space-y-4 pt-2">
                      <PriceTag product={item} displayCurrency={ctx.displayCurrency} rates={ctx.rates} locale={locale} dict={dict} />
                      {wa ? (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "md", "w-full")}>
                          <WhatsAppIcon className="h-4 w-4" /> {a.order}
                        </a>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="surface rounded-[var(--radius-card)] px-6 py-16 text-center" data-reveal>
            <p className="font-display text-2xl font-semibold">{a.emptyTitle}</p>
            <p className="mx-auto mt-3 max-w-md text-grey">{a.emptyLead}</p>
            {generalWa ? (
              <a href={generalWa} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "md", "mt-8")}>
                <WhatsAppIcon className="h-4 w-4" /> WhatsApp
              </a>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
