import Link from "next/link";
import { Gift } from "lucide-react";
import { FacebookIcon, InstagramIcon, TikTokIcon } from "@/components/brand";
import { buttonClass } from "@/components/ui";
import type { SiteContext } from "@/lib/data/public";
import type { Dictionary, Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import { handleFromUrl, videoEmbed } from "@/lib/social";
import type { Giveaway } from "@/lib/types";

/**
 * "Follow iZone": the shop's social accounts, its latest videos (official
 * TikTok / Instagram embeds, loaded only when scrolled to) and the giveaway.
 * Hidden until the owner adds a social link or starts a giveaway.
 */
export function FollowStrip({ ctx, dict, locale, giveaway }: { ctx: SiteContext; dict: Dictionary; locale: Locale; giveaway: Giveaway | null }) {
  const s = dict.social;
  const accounts = [
    { href: ctx.settings?.tiktok_url, network: "TikTok", Icon: TikTokIcon },
    { href: ctx.settings?.instagram_url, network: "Instagram", Icon: InstagramIcon },
    { href: ctx.settings?.facebook_url, network: "Facebook", Icon: FacebookIcon },
  ].filter((a) => a.href);
  const videos = (ctx.settings?.social_videos ?? []).map(videoEmbed).filter((v) => v !== null).slice(0, 3);
  if (!accounts.length && !giveaway) return null;

  return (
    <section className="stage light-top py-16 sm:py-24" aria-labelledby="follow-title" data-testid="follow-strip">
      <div className="container-page">
        <div className="flex flex-col items-center text-center" data-reveal>
          <h2 id="follow-title" className="text-sheen text-3xl font-bold sm:text-5xl">
            {s.followTitle}
          </h2>
          <p className="mt-3 max-w-xl text-grey sm:text-lg">{s.followLead}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {accounts.map(({ href, network, Icon }) => (
              <a key={network} href={href!} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "lg", "social-follow")}>
                <Icon className="h-5 w-5" />
                <span>{t(s.followOn, { network })}</span>
                {handleFromUrl(href) ? <span className="text-grey">{handleFromUrl(href)}</span> : null}
              </a>
            ))}
            {giveaway ? (
              <Link href={`/${locale}/giveaway`} className={buttonClass("primary", "lg", "exchange-cta")}>
                <Gift className="h-5 w-5" aria-hidden="true" /> {dict.giveaway.cta}
              </Link>
            ) : null}
          </div>
        </div>

        {videos.length ? (
          <div className="mt-12">
            <p className="eyebrow mb-5 text-center">{s.latestVideos}</p>
            <div className="mx-auto grid max-w-5xl justify-items-center gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {videos.map((v) => (
                <figure key={v.src} className="surface w-full max-w-[340px] overflow-hidden rounded-[var(--radius-card)] p-2" data-reveal>
                  <div className="relative aspect-[9/16] w-full overflow-hidden rounded-[1rem] bg-black">
                    <iframe
                      src={v.src}
                      title={t(s.watchOn, { network: v.network })}
                      loading="lazy"
                      allow="encrypted-media; picture-in-picture; fullscreen"
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="absolute inset-0 h-full w-full border-0"
                    />
                  </div>
                  <figcaption className="px-2 pb-1 pt-3 text-center text-xs">
                    <a href={v.href} target="_blank" rel="noopener noreferrer" className="text-grey hover:text-white">
                      {t(s.watchOn, { network: v.network })} ↗
                    </a>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
