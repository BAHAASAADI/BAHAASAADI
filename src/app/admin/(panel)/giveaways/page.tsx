import Link from "next/link";
import { GiveawayForm } from "@/components/admin/giveaway-form";
import { Empty, PageHeader, Panel, table, tableWrap, td, th } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { hasRole, requireAdmin } from "@/lib/admin/auth";
import { dateTime } from "@/lib/admin/data";
import type { Giveaway } from "@/lib/types";

export const metadata = { title: "Giveaways" };

export default async function GiveawaysPage() {
  const { supabase, admin } = await requireAdmin();
  const [{ data }, { data: counts }] = await Promise.all([
    supabase.from("giveaways").select("*").order("created_at", { ascending: false }),
    supabase.from("giveaway_entries").select("giveaway_id"),
  ]);
  const rows = (data ?? []) as Giveaway[];
  const entries: Record<string, number> = {};
  for (const r of counts ?? []) entries[r.giveaway_id] = (entries[r.giveaway_id] ?? 0) + 1;
  const now = new Date().toISOString();

  return (
    <>
      <PageHeader
        title="Giveaways"
        description="Visitors follow iZone and leave their WhatsApp number to enter. Every entrant is also added to Customers, with their consent to be contacted on WhatsApp."
      />
      {rows.length ? (
        <div className={`${tableWrap} mb-8`}>
          <table className={table}>
            <thead>
              <tr>
                <th className={th}>Giveaway</th>
                <th className={th}>Prize</th>
                <th className={th}>Last day</th>
                <th className={th}>Entries</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((g) => (
                <tr key={g.id}>
                  <td className={td}>
                    <Link href={`/admin/giveaways/${g.id}`} className="font-medium hover:underline">
                      {g.title}
                    </Link>
                  </td>
                  <td className={td}>{g.prize}</td>
                  <td className={td}>{dateTime(g.ends_at, false)}</td>
                  <td className={td}>{entries[g.id] ?? 0}</td>
                  <td className={td}>
                    {g.winner_entry_id ? <Badge tone="muted">Winner drawn</Badge> : !g.is_active ? <Badge tone="muted">Hidden</Badge> : g.ends_at > now ? <Badge tone="solid">Running</Badge> : <Badge>Ended</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mb-8">
          <Empty>No giveaways yet.</Empty>
        </div>
      )}
      {hasRole(admin.role, "manager") ? (
        <Panel title="New giveaway">
          <GiveawayForm />
        </Panel>
      ) : null}
    </>
  );
}
