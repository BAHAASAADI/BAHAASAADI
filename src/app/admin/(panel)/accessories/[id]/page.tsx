import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { adjustAccessoryStock, deleteAccessory, reverseAccessorySale, sellAccessory } from "@/app/admin/actions/accessories";
import { ACCESSORY_CATEGORY_LABEL, AccessoryForm } from "@/components/admin/accessory-form";
import { ActionButton, ActionForm, SubmitButton } from "@/components/admin/forms";
import { PhotoManager } from "@/components/admin/photo-manager";
import { ACCESSORY_PHOTOS } from "@/components/admin/photos";
import { Empty, PageHeader, Panel, table, tableWrap, td, th } from "@/components/admin/ui";
import { Field, Input, Notice } from "@/components/ui";
import { hasRole, requireAdmin } from "@/lib/admin/auth";
import { dateTime, getLookups, money } from "@/lib/admin/data";
import type { Accessory, AccessoryPhoto, AccessorySale } from "@/lib/types";

export const metadata = { title: "Accessory" };

export default async function AccessoryAdminPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { supabase, admin } = await requireAdmin();
  const { id } = await params;
  const { created } = await searchParams;
  const { shops, shopById, currencies, mainCurrency, adminNames } = await getLookups();
  const [{ data }, { data: photos }, { data: sales }] = await Promise.all([
    supabase.from("accessories").select("*").eq("id", id).maybeSingle(),
    supabase.from("accessory_photos").select("*").eq("accessory_id", id).order("sort_order"),
    supabase.from("accessory_sales").select("*").eq("accessory_id", id).order("sold_at", { ascending: false }).limit(100),
  ]);
  if (!data) notFound();
  const a = data as Accessory;
  const isManager = hasRole(admin.role, "manager");
  const effective = a.offer_price ?? a.price;
  const saleRows = (sales ?? []) as AccessorySale[];

  return (
    <>
      <PageHeader
        title={a.name}
        back={{ href: "/admin/accessories", label: "Accessories" }}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <span>{ACCESSORY_CATEGORY_LABEL[a.category]}</span>
            <span>{shopById[a.shop_id]?.name}</span>
            <span dir="ltr">{money(effective, a.currency)}</span>
            <span>{a.is_published ? (a.stock > 0 ? "Shown on the website" : "Hidden on the website until back in stock") : "Hidden on the website"}</span>
          </span>
        }
        actions={
          <>
            {a.is_published && a.stock > 0 ? (
              <Link href="/en/accessories" target="_blank" className="inline-flex h-9 items-center gap-2 rounded-full border border-line px-4 text-xs hover:border-white">
                <ExternalLink className="h-3.5 w-3.5" /> View on website
              </Link>
            ) : null}
            {isManager ? (
              <ActionButton action={deleteAccessory} fields={{ id: a.id }} variant="danger" confirm="Delete this accessory? Its past sales are kept." redirectTo="/admin/accessories?deleted=1">
                Delete
              </ActionButton>
            ) : null}
          </>
        }
      />
      {created ? (
        <div className="mb-6">
          <Notice tone="success">Accessory added. You can add photos below.</Notice>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Stock" description="Pieces you have now. Sales lower it automatically.">
          <p className="text-5xl font-semibold tracking-tight" data-testid="accessory-stock">
            {a.stock}
          </p>
          <p className="mt-1 text-sm text-grey">{a.stock === 1 ? "piece in stock" : "pieces in stock"}</p>
          <ActionForm action={adjustAccessoryStock} className="mt-6" resetOnSuccess>
            <input type="hidden" name="id" value={a.id} />
            <Field label="Adjust stock" htmlFor="change" hint="A delivery: 5. Damaged or lost: -1. This is not a sale.">
              <div className="flex gap-2">
                <Input id="change" name="change" type="number" step={1} inputMode="numeric" required placeholder="+5 or -1" />
                <SubmitButton variant="outline">Update</SubmitButton>
              </div>
            </Field>
          </ActionForm>
        </Panel>

        <Panel title="Record sale">
          {a.stock > 0 ? (
            <ActionForm action={sellAccessory} className="grid gap-4 sm:grid-cols-2" resetOnSuccess>
              <input type="hidden" name="id" value={a.id} />
              <Field label="Quantity" htmlFor="quantity">
                <Input id="quantity" name="quantity" type="number" min={1} max={a.stock} step={1} defaultValue={1} required />
              </Field>
              <Field label={`Price each (${a.currency})`} htmlFor="unit_price" hint={`Leave empty for ${money(effective, a.currency)}.`}>
                <Input id="unit_price" name="unit_price" type="number" min={0} step="0.01" inputMode="decimal" />
              </Field>
              <Field label="Customer name" htmlFor="customer_name">
                <Input id="customer_name" name="customer_name" />
              </Field>
              <Field label="Customer phone" htmlFor="customer_phone">
                <Input id="customer_phone" name="customer_phone" type="tel" />
              </Field>
              <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
                <Input id="notes" name="notes" />
              </Field>
              <div className="sm:col-span-2">
                <SubmitButton>Record sale</SubmitButton>
              </div>
            </ActionForm>
          ) : (
            <Empty>Out of stock. Add pieces with “Adjust stock” to sell again.</Empty>
          )}
        </Panel>
      </div>

      <Panel title="Photos" className="mt-6">
        <PhotoManager productId={a.id} photos={(photos ?? []) as AccessoryPhoto[]} owner={ACCESSORY_PHOTOS} />
      </Panel>

      <Panel title="Details" className="mt-6">
        <AccessoryForm accessory={a} shops={shops} currencies={currencies} mainCurrency={mainCurrency} canEditPrices={isManager} />
      </Panel>

      <Panel title="Sales of this accessory" className="mt-6">
        {saleRows.length ? (
          <div className={tableWrap}>
            <table className={table}>
              <thead>
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Qty</th>
                  <th className={th}>Price each</th>
                  <th className={th}>Total ({mainCurrency})</th>
                  <th className={th}>Customer</th>
                  <th className={th}>By</th>
                  {isManager ? <th className={th} /> : null}
                </tr>
              </thead>
              <tbody>
                {saleRows.map((s) => (
                  <tr key={s.id}>
                    <td className={td}>{dateTime(s.sold_at)}</td>
                    <td className={td}>{s.quantity}</td>
                    <td className={td} dir="ltr">{money(s.unit_price, s.currency)}</td>
                    <td className={td} dir="ltr">{money(s.total_main, mainCurrency)}</td>
                    <td className={`${td} text-grey`}>{[s.customer_name, s.customer_phone].filter(Boolean).join(" · ") || "—"}</td>
                    <td className={`${td} text-grey`}>{s.created_by ? (adminNames[s.created_by] ?? "—") : "—"}</td>
                    {isManager ? (
                      <td className={td}>
                        <ActionButton action={reverseAccessorySale} fields={{ sale_id: s.id, id: a.id }} confirm="Reverse this sale and put the pieces back in stock?">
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
          <Empty>No sales yet.</Empty>
        )}
      </Panel>
    </>
  );
}
