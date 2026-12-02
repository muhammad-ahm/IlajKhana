import { redirect } from "next/navigation";
import SummaryView from "@/components/SummaryView";
import { getActiveProfileContext } from "@/lib/active-profile";
import { getRecordsStore } from "@/lib/records-store";
import { currentUserId } from "@/lib/session";
import { getVisitStore } from "@/lib/visit-store";

export const dynamic = "force-dynamic";

export default async function SummaryPage() {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const { identity, active, profileId } = await getActiveProfileContext(uid);
  if (!identity) redirect("/login");
  const [emergency, visits] = await Promise.all([
    getRecordsStore().getEmergencyCard(uid),
    getVisitStore().list(uid, profileId),
  ]);
  return (
    <SummaryView
      ilajkhanaId={identity.ilajkhanaId}
      profileName={active ? active.name : identity.fullName}
      isSelf={!active || active.relation === "me"}
      emergency={emergency}
      visits={visits}
    />
  );
}
