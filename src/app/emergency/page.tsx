import { redirect } from "next/navigation";
import EmergencyView from "@/components/EmergencyView";
import { getStore } from "@/lib/identity-store";
import { getRecordsStore } from "@/lib/records-store";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function EmergencyPage() {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const [profile, card] = await Promise.all([
    getStore().findById(uid),
    getRecordsStore().getEmergencyCard(uid),
  ]);
  if (!profile) redirect("/login");
  return <EmergencyView patientName={profile.fullName} card={card} />;
}
