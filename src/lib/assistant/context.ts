import "server-only";
import { displayPrice, formatMoney } from "@/lib/currency";
import { getAccessories, getActiveGiveaway, getFaqs, getModels, getSellContext, getSiteContext, getVisibleProducts } from "@/lib/data/public";
import { formatStorage } from "@/lib/format";
import { getDictionary, type Locale } from "@/lib/i18n";

/** How the assistant behaves. Kept first and unchanged so it is cached between requests. */
const RULES = `You are the iZone assistant on the iZone website. iZone is an independent shop that sells only Apple products: it buys and sells iPhones and sells accessories. Visitors use you when they need help or don't know how to do something on the website.

How to answer:
- Reply in the language the visitor writes in (French, Arabic, English; Algerian Arabic is fine). If unsure, use the language of the page they are on.
- Be warm, short and practical: usually two to five sentences, or a short list starting with "- ". Plain text only: no headings, tables or bold.
- Use only the shop information below. Never invent phones, prices, stock, opening hours, delivery, payment methods, warranties or promotions. If the information is not below, say you don't know and give the WhatsApp number or phone number so the team can answer.
- Prices of phones for sale and trade-in "up to" amounts below are current. A trade-in estimate is only an estimate: the final price is confirmed after the shop inspects the phone. For an exact estimate, send the visitor to the sell calculator.
- When you point to a page, write its path exactly as listed (for example /fr/sell); the website turns it into a link.
- You cannot reserve phones, send messages or take payments yourself. Explain which button to use instead (for example "Reserve this phone" or "Ask about this phone" on the phone's page, or the green WhatsApp button).
- Never ask for passwords, card numbers, iCloud details or other sensitive data. If a visitor shares them, tell them not to.
- If asked about something unrelated to iZone, Apple products or this website, answer in one sentence at most and bring the conversation back to how you can help with iZone.`;

/**
 * Builds the system prompt from the live database: shops, contact details,
 * stock for sale, trade-in prices and FAQs. Every value comes from the
 * dashboard; nothing is invented here.
 */
export async function buildAssistantContext(locale: Locale): Promise<{ rules: string; facts: string }> {
  const dict = getDictionary(locale);
  const [ctx, products, sell, faqs, models, accessories, giveaway] = await Promise.all([
    getSiteContext(),
    getVisibleProducts(),
    getSellContext(),
    getFaqs(locale),
    getModels(),
    getAccessories().catch(() => []),
    getActiveGiveaway().catch(() => null),
  ]);
  const main = ctx.settings?.main_currency ?? ctx.displayCurrency;
  const fmt = "en-GB";
  const lines: string[] = [];

  const page = (path: string) => `/${locale}${path}`;
  lines.push("WEBSITE PAGES (paths for the visitor's language)");
  lines.push(`- Home: /${locale}`);
  lines.push(`- Buy an iPhone (all phones for sale, with filters for model, price, storage, colour, battery, condition): ${page("/buy")}`);
  lines.push(`- Accessories for sale (cases, screen protectors, chargers, cables, audio; order on WhatsApp): ${page("/accessories")}`);
  lines.push(`- Exchange your iPhone (choose the phone you have and a phone in stock, see the difference to pay, send the request or send it on WhatsApp; each phone page also has "Exchange my phone for this one"): ${page("/exchange")}`);
  lines.push(`- Sell your iPhone (8-step calculator that gives an instant estimate, then an enquiry form with photos): ${page("/sell")}`);
  lines.push(`- Our shops: ${page("/shops")}`);
  lines.push(`- Contact (message form, WhatsApp, phone): ${page("/contact")}`);
  lines.push(`- Questions and answers: ${page("/faq")}`);
  lines.push(`- Search: ${page("/search")}`);
  if (giveaway) lines.push(`- Giveaway "${giveaway.title}" (prize: ${giveaway.prize}; last day ${giveaway.ends_at.slice(0, 10)}; enter by following iZone and leaving a WhatsApp number): ${page("/giveaway")}`);
  lines.push(`- Trade-in conditions: ${page("/trade-in-conditions")}`);
  lines.push("Each phone for sale has its own page with photos, full details, a WhatsApp button, \"Ask about this phone\" and \"Reserve this phone\".");
  lines.push("The language menu at the top switches between English, French and Arabic.");

  lines.push("", "CONTACT");
  if (ctx.whatsappNumber) lines.push(`- WhatsApp: ${ctx.whatsappNumber}`);
  if (ctx.settings?.contact_phone) lines.push(`- Telephone: ${ctx.settings.contact_phone}`);
  if (ctx.settings?.contact_email) lines.push(`- Email: ${ctx.settings.contact_email}`);
  if (ctx.settings?.tiktok_url) lines.push(`- TikTok: ${ctx.settings.tiktok_url}`);
  if (ctx.settings?.instagram_url) lines.push(`- Instagram: ${ctx.settings.instagram_url}`);
  if (ctx.settings?.facebook_url) lines.push(`- Facebook: ${ctx.settings.facebook_url}`);

  lines.push("", "SHOPS");
  if (ctx.shops.length) {
    for (const s of ctx.shops) {
      const parts = [s.name, [s.address, s.city, s.country].filter(Boolean).join(", ")];
      if (s.opening_hours) parts.push(`opening hours: ${s.opening_hours.replace(/\s*\n\s*/g, "; ")}`);
      if (s.phone) parts.push(`telephone: ${s.phone}`);
      if (s.whatsapp) parts.push(`WhatsApp: ${s.whatsapp}`);
      if (s.maps_url) parts.push(`map: ${s.maps_url}`);
      lines.push(`- ${parts.filter(Boolean).join(" | ")}`);
    }
  } else {
    lines.push("- No shop details have been published yet.");
  }

  lines.push("", `PHONES FOR SALE NOW (prices in ${main}; "reserved" means someone is holding it)`);
  if (products.length) {
    for (const p of products.slice(0, 80)) {
      const effective = Number(p.offer_price ?? p.price);
      const price = displayPrice(effective, p.currency, main, ctx.rates, fmt).text;
      const details = [
        `${p.model?.name ?? "iPhone"} ${formatStorage(p.storage_gb)}`,
        p.color,
        `condition: ${dict.conditions[p.condition]}`,
        p.battery_health != null ? `battery ${p.battery_health}%` : null,
        `original parts: ${dict.product[`parts_${p.parts_status}`]}`,
        `price ${price}${p.offer_price != null ? " (special offer)" : ""}`,
        p.shop ? `at ${p.shop.name}` : null,
        p.status === "reserved" ? "reserved" : "available",
        `page ${page(`/buy/${p.inventory_id}`)}`,
      ];
      lines.push(`- ${details.filter(Boolean).join(" | ")}`);
    }
    if (products.length > 80) lines.push(`- …and ${products.length - 80} more on ${page("/buy")}`);
  } else {
    lines.push("- No phones are listed for sale right now. Suggest contacting the shop on WhatsApp.");
  }

  lines.push("", `ACCESSORIES IN STOCK (iZone sells accessories but does not buy them; prices in ${main}; order with the WhatsApp button on ${page("/accessories")})`);
  if (accessories.length) {
    for (const a of accessories.slice(0, 80)) {
      const price = displayPrice(Number(a.offer_price ?? a.price), a.currency, main, ctx.rates, fmt).text;
      const details = [
        a.name,
        dict.accessories.categories[a.category],
        a.compatible_with ? `fits ${a.compatible_with}` : null,
        a.color,
        a.is_new ? "new" : "used",
        `price ${price}${a.offer_price != null ? " (special offer)" : ""}`,
        `${a.stock} in stock`,
        a.shop ? `at ${a.shop.name}` : null,
      ];
      lines.push(`- ${details.filter(Boolean).join(" | ")}`);
    }
  } else {
    lines.push("- No accessories are in stock right now. Suggest asking the shop on WhatsApp.");
  }

  lines.push("", `TRADE-IN: HIGHEST PRICE WE PAY PER MODEL (in ${main}, for the best storage in perfect condition; the calculator gives the real estimate)`);
  const priced = models.filter((m) => sell.bestPrices[m.id]);
  if (priced.length) {
    for (const m of priced) lines.push(`- ${m.name}: up to ${formatMoney(sell.bestPrices[m.id], main, fmt)}`);
    lines.push("- Models not listed: the shop sends an offer after the enquiry.");
  } else {
    lines.push("- No trade-in prices are published yet; after an enquiry the shop sends an offer.");
  }
  lines.push("How selling works: choose the model, storage, condition and battery health, answer yes/no questions about what works, say which parts were replaced, add photos, get the estimate, then send the enquiry or send it on WhatsApp. The shop contacts the visitor, inspects the phone in store and confirms the final price.");

  if (faqs.length) {
    lines.push("", "QUESTIONS AND ANSWERS");
    for (const f of faqs) lines.push(`Q: ${f.question}\nA: ${f.answer}`);
  }

  return { rules: RULES, facts: lines.join("\n") };
}
