import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftRight, ArrowRight, ArrowUpRight, Mail, Phone, Star } from "lucide-react";
import { AppleLogo, Logo, WhatsAppIcon } from "@/components/brand";
import { DeviceVisual } from "@/components/site/device";
import { Parallax } from "@/components/site/motion";
import { ProductCard, ProductGrid } from "@/components/site/product-card";
import { FollowStrip } from "@/components/site/follow-strip";
import { ShopCard } from "@/components/site/shop-card";
import { buttonClass, SectionHeading } from "@/components/ui";
import { getActiveGiveaway, getProducts, getReviews, getShopStockCounts, getSiteContext, getStockSummary } from "@/lib/data/public";
import { telLink, whatsappLink } from "@/lib/format";
import { getDictionary, isLocale, t } from "@/lib/i18n";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);

  const ctx = await getSiteContext();
  const [featured, recent, summary, reviews, shopCounts, giveaway] = await Promise.all([
    getProducts({ featured: true, includeReserved: true }, 8),
    getProducts({ includeReserved: true }, 8),
    getStockSummary(),
    getReviews(),
    getShopStockCounts(),
    getActiveGiveaway().catch(() => null),
  ]);
  const totalStock = summary.reduce((n, s) => n + s.count, 0);
  const cardProps = { dict, locale, displayCurrency: ctx.displayCurrency, rates: ctx.rates };
  const wa = whatsappLink(ctx.whatsappNumber, dict.whatsapp.general);
  const phone = ctx.settings?.contact_phone || ctx.primaryShop?.phone;
  const tel = telLink(phone);
  const email = ctx.settings?.contact_email;

  return (
    <>
      {/* HERO — the logo is the main identity, lit like a product on stage */}
      <section className="stage light-grid -mt-px pb-24 pt-14 sm:pb-32 sm:pt-20">
        <div className="container-page relative">
          <div className="relative flex flex-col items-center text-center">
            {/* The iZone name is the brightest element on the site; the Apple mark sits on its right */}
            <h1 className="animate-rise relative flex w-full items-center justify-center gap-[3vw] sm:gap-6" dir="ltr">
              <Logo priority className="logo-max-glow w-[min(66vw,620px)]" sizes="(min-width: 900px) 620px, 66vw" />
              {/* Same height as the letters of the wordmark (letters fill 94% of the logo image) */}
              <AppleLogo className="logo-max-glow h-[min(17vw,160px)] w-auto shrink-0 text-white" />
            </h1>
            <p className="animate-rise relative mt-6 sm:mt-8" style={{ ["--rise-delay" as string]: "150ms" }}>
              <span className="text-rough ps-[0.34em] text-[0.95rem] tracking-[0.34em] sm:text-[1.6rem]">{dict.common.slogan}</span>
            </p>
          </div>

          <div className="mx-auto mt-16 grid max-w-6xl items-center gap-14 sm:mt-24 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-10">
            <div className="animate-rise min-w-0 text-center lg:text-start" style={{ ["--rise-delay" as string]: "300ms" }}>
              <p className="text-rough-heavy text-[2.7rem] leading-[0.98] sm:text-[4.6rem]" dir="ltr">
                {dict.hero.headline}
              </p>
              {/* Exchange is the main action: first and brightest; Buy and Sell under it */}
              <div className="mt-10 flex flex-col gap-3">
                <Link href={`/${locale}/exchange`} className={buttonClass("primary", "lg", "exchange-cta w-full sm:h-16 sm:text-base lg:w-auto lg:self-start")} data-testid="hero-exchange">
                  <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
                  {dict.exchange.cta}
                  <ArrowUpRight className="btn-arrow h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                </Link>
                <div className="flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
                  <Link href={`/${locale}/buy`} className={buttonClass("outline", "lg")}>
                    {dict.common.buyCta}
                    <ArrowUpRight className="btn-arrow h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                  </Link>
                  <Link href={`/${locale}/sell`} className={buttonClass("outline", "lg")}>
                    {dict.common.sellCta}
                    <ArrowUpRight className="btn-arrow h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                  </Link>
                </div>
              </div>
              {totalStock ? (
                <p className="mt-8 flex items-center justify-center gap-2 text-sm text-grey lg:justify-start">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                  </span>
                  {totalStock === 1 ? dict.home.stockCountOne : t(dict.home.stockCount, { count: totalStock })} · {dict.common.available}
                </p>
              ) : null}
              {reviews.length ? (
                <div className="mt-8" aria-label={dict.home.reviewsTitle}>
                  <p className="eyebrow wa-link mb-3 text-[0.65rem]">{dict.home.reviewsTitle}</p>
                  <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
                    {reviews.slice(0, 3).map((r) => (
                      <figure key={r.id} className="review-glow w-[78%] shrink-0 snap-start rounded-2xl p-4 text-start sm:w-auto">
                        <div className="flex gap-0.5" aria-label={`${r.rating}/5`}>
                          {Array.from({ length: 5 }, (_, k) => (
                            <Star key={k} className={`h-3 w-3 ${k < r.rating ? "fill-[#25D366] text-[#25D366]" : "text-white/20"}`} aria-hidden="true" />
                          ))}
                        </div>
                        <blockquote className="mt-2 line-clamp-3 text-xs leading-relaxed text-white">“{r.body}”</blockquote>
                        <figcaption className="mt-2 truncate text-[0.7rem] text-grey">
                          {r.author_name}
                          {r.source ? <span className="text-muted"> · {r.source}</span> : null}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Product stage: one composition. The shop phone stands behind, angled
                towards the iZone phone, which overlaps it and casts a soft shadow on it;
                both stand on the same glossy floor with mirrored reflections. */}
            <div className="animate-rise relative mx-auto h-[27rem] w-full min-w-0 max-w-[30rem] sm:h-[33rem]" style={{ ["--rise-delay" as string]: "450ms" }}>
              <div className="phone-stage-light" aria-hidden="true" />
              <div className="absolute bottom-[9%] left-1/2 h-8 w-[78%] -translate-x-1/2 rounded-[50%] bg-black/90 blur-xl" aria-hidden="true" />
              <div className="absolute bottom-[10%] left-1/2 h-px w-[86%] -translate-x-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent" aria-hidden="true" />
              <Parallax speed={0.04} className="absolute left-[3%] top-[8%] z-0 w-[42%]">
                <DeviceVisual
                  photo="/brand/boutique.jpg"
                  alt={dict.hero.photoAlt}
                  transform="perspective(1300px) translateZ(-40px) rotateY(16deg) rotateZ(-4deg)"
                  className="brightness-[0.92]"
                  reflection
                />
              </Parallax>
              <Parallax speed={0.08} className="animate-float absolute left-[41%] top-[2%] z-10 w-[44%]">
                <DeviceVisual transform="perspective(1300px) rotateY(-14deg) rotateZ(2deg)" castShadow reflection />
              </Parallax>
            </div>
          </div>
        </div>
      </section>

      <hr className="light-rule" />

      {/* FOLLOW US — growing the TikTok / Instagram accounts is a main goal */}
      <FollowStrip ctx={ctx} dict={dict} locale={locale} giveaway={giveaway} />

      {/* FEATURED */}
      {featured.length ? (
        <section className="stage light-top py-20 sm:py-28">
          <div className="container-page">
            <SectionHeading
              title={dict.home.featuredTitle}
              lead={dict.home.featuredLead}
              action={<Link href={`/${locale}/buy`} className={buttonClass("outline", "md")}>{dict.common.viewAll}</Link>}
            />
            <ProductGrid>
              {featured.map((p, i) => (
                <ProductCard key={p.id} product={p} priority={i < 2} index={i} {...cardProps} />
              ))}
            </ProductGrid>
          </div>
        </section>
      ) : null}

      {/* RECENTLY ADDED */}
      <section className="stage light-top py-20 sm:py-28">
        <div className="container-page">
          <SectionHeading
            title={dict.home.recentTitle}
            lead={dict.home.recentLead}
            action={recent.length ? <Link href={`/${locale}/buy`} className={buttonClass("outline", "md")}>{dict.common.viewAll}</Link> : null}
          />
          {recent.length ? (
            <ProductGrid>
              {recent.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} {...cardProps} />
              ))}
            </ProductGrid>
          ) : (
            <div className="surface rounded-[var(--radius-card)] px-6 py-16 text-center" data-reveal>
              <p className="font-display text-2xl font-semibold">{dict.home.emptyStockTitle}</p>
              <p className="mx-auto mt-3 max-w-md text-grey">{dict.home.emptyStockLead}</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                {wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp")}>
                    <WhatsAppIcon className="h-4 w-4" /> WhatsApp
                  </a>
                ) : null}
                <Link href={`/${locale}/sell`} className={buttonClass("outline")}>
                  {dict.common.sellCta}
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* AVAILABLE STOCK */}
      {summary.length ? (
        <section className="stage light-grid py-20 sm:py-28">
          <div className="container-page">
            <SectionHeading
              title={dict.home.stockTitle}
              lead={dict.home.stockLead}
              action={
                <p className="text-sm text-grey">
                  {totalStock === 1 ? dict.home.stockCountOne : t(dict.home.stockCount, { count: totalStock })}
                </p>
              }
            />
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {summary.map(({ model, count }, i) => (
                <li key={model.id} data-reveal style={{ ["--reveal-delay" as string]: `${Math.min(i, 6) * 60}ms` }}>
                  <Link
                    href={`/${locale}/buy?model=${model.slug}&reserved=1`}
                    className="surface surface-interactive group flex items-center justify-between gap-4 rounded-2xl px-6 py-5"
                  >
                    <span className="font-display text-lg font-medium">{model.name}</span>
                    <span className="flex items-center gap-2 text-sm text-grey">
                      {count === 1 ? dict.home.stockCountOne : t(dict.home.stockCount, { count })}
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {/* HOW TO SELL — a real sequence, so the steps are numbered */}
      <section className="stage light-top py-20 sm:py-28">
        <div className="container-page">
          <SectionHeading
            eyebrow={dict.common.sellCta}
            title={dict.home.howTitle}
            action={
              <Link href={`/${locale}/sell`} className={buttonClass("primary", "md")}>
                {dict.common.sellCta}
                <ArrowUpRight className="btn-arrow h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            }
          />
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {dict.home.howSteps.map((step, i) => (
              <li
                key={step.title}
                className="surface surface-interactive flex flex-col rounded-[var(--radius-card)] p-7"
                data-reveal
                style={{ ["--reveal-delay" as string]: `${i * 90}ms` }}
              >
                <span className="text-sheen-soft font-display text-5xl font-medium">0{i + 1}</span>
                <h3 className="mt-10 text-xl font-semibold">{step.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-grey">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* WHY IZONE */}
      <section className="stage light-grid py-20 sm:py-28">
        <div className="container-page">
          <SectionHeading title={dict.home.whyTitle} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {dict.home.whyItems.map((item, i) => (
              <div
                key={item.title}
                className="surface surface-interactive overflow-hidden rounded-[var(--radius-card)] p-8"
                data-reveal
                style={{ ["--reveal-delay" as string]: `${i * 90}ms` }}
              >
                <div className="pointer-events-none absolute -top-16 left-1/2 h-32 w-48 -translate-x-1/2 rounded-full bg-white/[0.07] blur-2xl" aria-hidden="true" />
                <h3 className="relative text-lg font-semibold">{item.title}</h3>
                <p className="relative mt-3 text-sm leading-relaxed text-grey">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SHOPS */}
      {ctx.shops.length ? (
        <section className="stage light-top py-20 sm:py-28">
          <div className="container-page">
            <SectionHeading
              title={dict.home.shopsTitle}
              action={<Link href={`/${locale}/shops`} className={buttonClass("outline", "md")}>{dict.common.viewAll}</Link>}
            />
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {ctx.shops.slice(0, 3).map((shop, i) => (
                <div key={shop.id} data-reveal style={{ ["--reveal-delay" as string]: `${i * 90}ms` }}>
                  <ShopCard shop={shop} dict={dict} locale={locale} stockCount={shopCounts[shop.id] ?? 0} fallbackWhatsapp={ctx.settings?.whatsapp_number} />
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* CONTACT — closing section lit from below */}
      <section className="stage light-bottom py-20 sm:py-28">
        <div className="container-page">
          <div className="surface relative overflow-hidden rounded-[2rem] px-6 py-16 text-center sm:px-12 sm:py-20" data-reveal>
            <div className="glow-orb left-1/2 top-0 h-72 w-[40rem] max-w-full -translate-x-1/2 -translate-y-1/2" aria-hidden="true" />
            <h2 className="text-sheen relative text-3xl font-semibold sm:text-5xl">{dict.home.contactTitle}</h2>
            <p className="relative mx-auto mt-4 max-w-md text-grey">{dict.home.contactLead}</p>
            <div className="relative mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap">
              {wa ? (
                <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp")}>
                  <WhatsAppIcon className="h-4 w-4" /> WhatsApp
                </a>
              ) : null}
              {tel ? (
                <a href={tel} className={buttonClass("outline")} dir="ltr">
                  <Phone className="h-4 w-4" aria-hidden="true" /> {phone}
                </a>
              ) : null}
              {email ? (
                <a href={`mailto:${email}`} className={buttonClass("outline")}>
                  <Mail className="h-4 w-4" aria-hidden="true" /> {email}
                </a>
              ) : null}
              <Link href={`/${locale}/contact`} className={buttonClass("outline")}>
                {dict.nav.contact}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
