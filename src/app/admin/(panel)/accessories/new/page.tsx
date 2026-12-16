import { AccessoryForm } from "@/components/admin/accessory-form";
import { PageHeader } from "@/components/admin/ui";
import { hasRole, requireAdmin } from "@/lib/admin/auth";
import { getLookups } from "@/lib/admin/data";

export const metadata = { title: "Add accessory" };

export default async function NewAccessoryPage() {
  const { admin } = await requireAdmin();
  const { shops, currencies, mainCurrency } = await getLookups();
  return (
    <>
      <PageHeader title="Add accessory" back={{ href: "/admin/accessories", label: "Accessories" }} description="After saving you can add photos." />
      <AccessoryForm shops={shops} currencies={currencies} mainCurrency={mainCurrency} canEditPrices={hasRole(admin.role, "manager")} />
    </>
  );
}
