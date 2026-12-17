import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Gift } from "lucide-react";
import { FacebookIcon, InstagramIcon, TikTokIcon } from "@/components/brand";
import { GiveawayForm } from "@/components/site/giveaway-form";
import { PageHero } from "@/components/site/page-hero";
import { buttonClass } from "@/components/ui";
import { getActiveGiveaway, getSiteContext } from "@/lib/data/public";
import { formatDate } from "@/lib/format";
import { getDictionary, intlLocale, isLocale, t } from "@/lib/i18n";
import { handleFromUrl } from "@/lib/social";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dict = getDictionary(locale);
  return { title: dict.giveaway.title, description: dict.giveaway.lead, alternates: { canonical: `/${locale}/giveaway` } };
}

export default async function GiveawayPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const g = dict.giveaway;
  const [ctx, giveaway] = await Promise.all([getSiteContext(), getActiveGiveaway().catch(() => null)]);
  const accounts = [
    { href: ctx.settings?.tiktok_url, network: "TikTok", Icon: TikTokIcon },
    { href: ctx.settings?.instagram_url, network: "Instagram", Icon: InstagramIcon },
    { href: ctx.settings?.facebook_url, network: "Facebook", Icon: FacebookIcon },
  ].filter((a) => a.href);
  const follow = accounts.length ? (
    <div className="flex flex-wrap gap-3">
      {accounts.map(({ href, network, Icon }) => (
        <a key={network} href={href!} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "md", "social-follow")}>
          <Icon className="h-4 w-4" /> {t(dict.social.followOn, { network })}
          {handleFromUrl(href) ? <span className="text-grey">{handleFromUrl(href)}</span> : null}
        </a>
      ))}
    </div>
  ) : null;

  return (
    <>
      <PageHero eyebrow={g.eyebrow} title={giveaway ? giveaway.title : g.none} lead={giveaway ? g.lead : g.noneLead} />
      <div className="container-page pb-10">
        {giveaway ? (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
            <section className="surface exchange-summary rounded-[var(--radius-card)] p-6 sm:p-8" aria-label={g.prize}>
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/40 bg-white/[0.06] shadow-[0_0_30px_-6px_rgba(255,255,255,0.6)]">
                <Gift className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="mt-6 text-xs uppercase tracking-[0.18em] text-grey">{g.prize}</p>
              <p className="text-sheen mt-1 font-display text-3xl font-bold sm:text-4xl" data-testid="giveaway-prize">
                {giveaway.prize}
              </p>
              <p className="mt-3 text-sm text-grey">{t(g.ends, { date: formatDate(giveaway.ends_at, intlLocale[locale]) })}</p>
              {giveaway.details ? <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-grey">{giveaway.details}</p> : null}
            </section>
            <div className="space-y-6">
              {follow ? (
                <section className="surface rounded-[var(--radius-card)] p-6 sm:p-8">
                  <h2 className="text-sheen flex items-center gap-3 text-2xl font-bold">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/30 text-sm">1</span>
                    {g.step1}
                  </h2>
                  <p className="mb-5 mt-2 text-sm text-grey">{g.step1Lead}</p>
                  {follow}
                </section>
              ) : null}
              <section className="surface rounded-[var(--radius-card)] p-6 sm:p-8">
                <h2 className="text-sheen mb-6 flex items-center gap-3 text-2xl font-bold">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/30 text-sm">{follow ? 2 : 1}</span>
                  {g.step2}
                </h2>
                <GiveawayForm giveawayId={giveaway.id} locale={locale} labels={g} />
              </section>
            </div>
          </div>
        ) : follow ? (
          <div className="surface flex flex-col items-center rounded-[var(--radius-card)] px-6 py-14 text-center">{follow}</div>
        ) : null}
      </div>
    </>
  );
}
