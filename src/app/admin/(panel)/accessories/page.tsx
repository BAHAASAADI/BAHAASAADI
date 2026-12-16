import Link from "next/link";
import { Plus } from "lucide-react";
import { reverseAccessorySale } from "@/app/admin/actions/accessories";
import { ACCESSORY_CATEGORY_LABEL } from "@/components/admin/accessory-form";
import { ActionButton } from "@/components/admin/forms";
import { Empty, PageHeader, Panel, StatCard, table, tableWrap, td, th } from "@/components/admin/ui";
import { Badge, buttonClass, Input, Select } from "@/components/ui";
import { hasRole, requireAdmin } from "@/lib/admin/auth";
import { dateTime, getLookups, money, resolvePeriod } from "@/lib/admin/data";
import { publicPhotoUrl } from "@/lib/env";
import { ACCESSORY_CATEGORIES, type Accessory, type AccessoryCategory, type AccessorySale } from "@/lib/types";

export const metadata = { title: "Accessories" };

type Row = Accessory & { photos: { path: string; sort_order: number }[] };

function StockBadge({ stock }: { stock: number }) {
  if (stock === 0) return <Badge tone="muted">Out of stock</Badge>;
  return <Badge tone={stock <= 2 ? "solid" : "outline"}>{stock} in stock</Badge>;
}

export default async function AccessoriesAdminPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; stock?: string; deleted?: string }> }) {
  const { supabase, admin } = await requireAdmin();
  const sp = await searchParams;
  const { shopById, mainCurrency, adminNames } = await getLookups();
  const isManager = hasRole(admin.role, "manager");

  let query = supabase.from("accessories").select("*, photos:accessory_photos(path,sort_order)").order("name").limit(1000);
  const q = (sp.q ?? "").trim().slice(0, 60);
  if (q) query = query.or(`name.ilike.%${q.replace(/[%,()]/g, "")}%,compatible_with.ilike.%${q.replace(/[%,()]/g, "")}%`);
  if (sp.category && ACCESSORY_CATEGORIES.includes(sp.category as AccessoryCategory)) query = query.eq("category", sp.category);
  if (sp.stock === "in") query = query.gt("stock", 0);
  if (sp.stock === "out") query = query.eq("stock", 0);
  const since = resolvePeriod("30d").from ?? "";
  const [{ data, error }, { data: sales }] = await Promise.all([
    query,
    supabase.from("accessory_sales").select("*").order("sold_at", { ascending: false }).limit(200),
  ]);
  const rows = (data ?? []) as Row[];
  const saleRows = (sales ?? []) as AccessorySale[];
  const recent = saleRows.filter((s) => s.sold_at >= since);
  const pieces = rows.reduce((n, r) => n + r.stock, 0);

  return (
    <>
      <PageHeader
        title="Accessories"
        description="Cases, screen protectors, chargers, cables and more. Sold from a stock count: the website shows an accessory only while at least one piece is in stock."
        actions={
          <Link href="/admin/accessories/new" className={buttonClass("primary", "sm")}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add accessory
          </Link>
        }
      />
      {sp.deleted ? <p className="mb-6 text-sm text-grey">Accessory deleted.</p> : null}

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Accessories" value={rows.length} hint={`${rows.filter((r) => r.stock > 0).length} in stock`} />
        <StatCard label="Pieces in stock" value={pieces} />
        <StatCard label="Sold (30 days)" value={recent.reduce((n, s) => n + s.quantity, 0)} hint="pieces" />
        <StatCard label="Sales (30 days)" value={money(recent.reduce((n, s) => n + Number(s.total_main), 0), mainCurrency)} hint={mainCurrency} />
      </div>

      <form method="get" className="mb-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_180px_auto]">
        <Input name="q" defaultValue={q} placeholder="Search name or model" aria-label="Search" />
        <Select name="category" defaultValue={sp.category ?? ""} aria-label="Category">
          <option value="">All categories</option>
          {ACCESSORY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {ACCESSORY_CATEGORY_LABEL[c]}
            </option>
          ))}
        </Select>
        <Select name="stock" defaultValue={sp.stock ?? ""} aria-label="Stock">
          <option value="">In and out of stock</option>
          <option value="in">In stock</option>
          <option value="out">Out of stock</option>
        </Select>
        <button type="submit" className={buttonClass("outline", "md")}>
          Filter
        </button>
      </form>

      {error ? <Empty>Could not load accessories: {error.message}</Empty> : null}
      {!error && !rows.length ? <Empty>No accessories yet. Use “Add accessory” to add your first one.</Empty> : null}

      {rows.length ? (
        <ul className="space-y-3 md:hidden">
          {rows.map((a) => {
            const cover = [...a.photos].sort((x, y) => x.sort_order - y.sort_order)[0];
            return (
              <li key={a.id}>
                <Link href={`/admin/accessories/${a.id}`} className="flex gap-3 rounded-2xl border border-line p-3">
                  <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line bg-black">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={publicPhotoUrl(cover.path)} alt="" className="h-full w-full object-cover" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-medium">{a.name}</span>
                      <StockBadge stock={a.stock} />
                    </span>
                    <span className="block text-xs text-grey">
                      {ACCESSORY_CATEGORY_LABEL[a.category]}
                      {a.compatible_with ? ` · ${a.compatible_with}` : ""}
                    </span>
                    <span className="mt-1 block text-sm">
                      {money(a.offer_price ?? a.price, a.currency)} <span className="text-xs text-grey">· {shopById[a.shop_id]?.name}</span>
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
      {rows.length ? (
        <div className={`${tableWrap} hidden md:block`}>
          <table className={table}>
            <thead>
              <tr>
                <th className={th}>Accessory</th>
                <th className={th}>Category</th>
                <th className={th}>Fits</th>
                <th className={th}>Price</th>
                <th className={th}>Stock</th>
                <th className={th}>Shop</th>
                <th className={th}>Website</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className={td}>
                    <Link href={`/admin/accessories/${a.id}`} className="font-medium hover:underline">
                      {a.name}
                    </Link>
                    {a.color ? <span className="block text-xs text-grey">{a.color}</span> : null}
                  </td>
                  <td className={td}>{ACCESSORY_CATEGORY_LABEL[a.category]}</td>
                  <td className={`${td} text-grey`}>{a.compatible_with ?? "—"}</td>
                  <td className={td} dir="ltr">
                    {money(a.offer_price ?? a.price, a.currency)}
                    {a.offer_price != null ? <span className="ms-2 text-xs text-muted line-through">{money(a.price, a.currency)}</span> : null}
                  </td>
                  <td className={td}>
                    <StockBadge stock={a.stock} />
                  </td>
                  <td className={td}>{shopById[a.shop_id]?.name ?? "—"}</td>
                  <td className={`${td} text-grey`}>{!a.is_published ? "Hidden" : a.stock > 0 ? "Shown" : "Hidden (no stock)"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <Panel title="Recent accessory sales" className="mt-10" description={`Totals in ${mainCurrency}.`}>
        {saleRows.length ? (
          <div className={tableWrap}>
            <table className={table}>
              <thead>
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Accessory</th>
                  <th className={th}>Qty</th>
                  <th className={th}>Price each</th>
                  <th className={th}>Total</th>
                  <th className={th}>Customer</th>
                  <th className={th}>By</th>
                  {isManager ? <th className={th} /> : null}
                </tr>
              </thead>
              <tbody>
                {saleRows.slice(0, 30).map((s) => (
                  <tr key={s.id}>
                    <td className={td}>{dateTime(s.sold_at)}</td>
                    <td className={td}>
                      {s.accessory_id ? (
                        <Link href={`/admin/accessories/${s.accessory_id}`} className="hover:underline">
                          {s.name}
                        </Link>
                      ) : (
                        s.name
                      )}
                    </td>
                    <td className={td}>{s.quantity}</td>
                    <td className={td} dir="ltr">{money(s.unit_price, s.currency)}</td>
                    <td className={td} dir="ltr">{money(s.total_main, mainCurrency)}</td>
                    <td className={`${td} text-grey`}>{[s.customer_name, s.customer_phone].filter(Boolean).join(" · ") || "—"}</td>
                    <td className={`${td} text-grey`}>{s.created_by ? (adminNames[s.created_by] ?? "—") : "—"}</td>
                    {isManager ? (
                      <td className={td}>
                        <ActionButton action={reverseAccessorySale} fields={{ sale_id: s.id, id: s.accessory_id ?? "" }} confirm="Reverse this sale and put the pieces back in stock?">
                          Reverse
                        </ActionButton>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No accessory sales yet.</Empty>
        )}
      </Panel>
    </>
  );
}
