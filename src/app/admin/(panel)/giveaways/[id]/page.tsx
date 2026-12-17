import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, ExternalLink } from "lucide-react";
import { deleteGiveawayEntry, drawGiveawayWinner } from "@/app/admin/actions/giveaways";
import { GiveawayForm } from "@/components/admin/giveaway-form";
import { ActionButton } from "@/components/admin/forms";
import { Empty, PageHeader, Panel, table, tableWrap, td, th } from "@/components/admin/ui";
import { buttonClass } from "@/components/ui";
import { hasRole, requireAdmin } from "@/lib/admin/auth";
import { dateTime } from "@/lib/admin/data";
import { whatsappLink } from "@/lib/format";
import type { Giveaway, GiveawayEntry } from "@/lib/types";

export const metadata = { title: "Giveaway" };

export default async function GiveawayAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, admin } = await requireAdmin();
  const { id } = await params;
  const [{ data }, { data: list }] = await Promise.all([
    supabase.from("giveaways").select("*").eq("id", id).maybeSingle(),
    supabase.from("giveaway_entries").select("*").eq("giveaway_id", id).order("created_at", { ascending: false }).limit(5000),
  ]);
  if (!data) notFound();
  const g = data as Giveaway;
  const entries = (list ?? []) as GiveawayEntry[];
  const winner = entries.find((e) => e.id === g.winner_entry_id) ?? null;
  const isManager = hasRole(admin.role, "manager");

  return (
    <>
      <PageHeader
        title={g.title}
        back={{ href: "/admin/giveaways", label: "Giveaways" }}
        description={`${g.prize} · last day ${dateTime(g.ends_at, false)} · ${entries.length} ${entries.length === 1 ? "entry" : "entries"}`}
        actions={
          <>
            <Link href="/en/giveaway" target="_blank" className="inline-flex h-9 items-center gap-2 rounded-full border border-line px-4 text-xs hover:border-white">
              <ExternalLink className="h-3.5 w-3.5" /> View on website
            </Link>
            <a href={`/admin/export?type=giveaway&id=${g.id}`} className="inline-flex h-9 items-center gap-2 rounded-full border border-line px-4 text-xs hover:border-white">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </a>
          </>
        }
      />

      <Panel title="Winner" className="mb-6">
        {winner ? (
          <div className="flex flex-wrap items-center justify-between gap-4" data-testid="giveaway-winner">
            <div>
              <p className="text-2xl font-semibold">{winner.name}</p>
              <p className="text-sm text-grey" dir="ltr">
                {winner.whatsapp}
                {winner.social_handle ? ` · ${winner.social_handle}` : ""}
              </p>
            </div>
            {whatsappLink(winner.whatsapp, `Hello ${winner.name}, congratulations! You won the iZone giveaway: ${g.prize}.`) ? (
              <a href={whatsappLink(winner.whatsapp, `Hello ${winner.name}, congratulations! You won the iZone giveaway: ${g.prize}.`)!} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "md")}>
                Message the winner on WhatsApp
              </a>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-grey">No winner yet. Draw one at random among the entries when the giveaway is over.</p>
        )}
        {isManager && entries.length ? (
          <div className="mt-4">
            <ActionButton action={drawGiveawayWinner} fields={{ id: g.id }} variant="primary" size="md" confirm={winner ? "Draw again? This replaces the current winner." : "Draw a winner at random now?"}>
              {winner ? "Draw again" : "Draw a winner"}
            </ActionButton>
          </div>
        ) : null}
      </Panel>

      <Panel title={`Entries (${entries.length})`} description="Check the username follows iZone before you announce the winner." className="mb-6">
        {entries.length ? (
          <div className={tableWrap}>
            <table className={table}>
              <thead>
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Name</th>
                  <th className={th}>WhatsApp</th>
                  <th className={th}>TikTok / Instagram</th>
                  <th className={th}>Language</th>
                  {isManager ? <th className={th} /> : null}
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className={td}>{dateTime(e.created_at)}</td>
                    <td className={td}>
                      {e.customer_id ? (
                        <Link href={`/admin/customers/${e.customer_id}`} className="hover:underline">
                          {e.name}
                        </Link>
                      ) : (
                        e.name
                      )}
                    </td>
                    <td className={td} dir="ltr">
                      {whatsappLink(e.whatsapp, `Hello ${e.name}, this is iZone.`) ? (
                        <a href={whatsappLink(e.whatsapp, `Hello ${e.name}, this is iZone.`)!} target="_blank" rel="noopener noreferrer" className="hover:underline">
                          {e.whatsapp}
                        </a>
                      ) : (
                        e.whatsapp
                      )}
                    </td>
                    <td className={`${td} text-grey`}>{e.social_handle ?? "—"}</td>
                    <td className={`${td} text-grey`}>{e.locale ?? "—"}</td>
                    {isManager ? (
                      <td className={td}>
                        <ActionButton action={deleteGiveawayEntry} fields={{ entry_id: e.id, id: g.id }} confirm="Remove this entry?">
                          Remove
                        </ActionButton>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No entries yet. Share the giveaway page on TikTok and Instagram.</Empty>
        )}
      </Panel>

      {isManager ? (
        <Panel title="Edit giveaway">
          <GiveawayForm giveaway={g} />
        </Panel>
      ) : null}
    </>
  );
}
