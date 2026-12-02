import { redirect } from "next/navigation";
import VisitsView from "@/components/VisitsView";
import { getActiveProfileContext } from "@/lib/active-profile";
import { currentUserId } from "@/lib/session";
import { getVisitStore } from "@/lib/visit-store";

export const dynamic = "force-dynamic";

export default async function VisitsPage() {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const { active, profileId } = await getActiveProfileContext(uid);
  const visits = await getVisitStore().list(uid, profileId);
  return <VisitsView visits={visits} activeProfile={active ? { name: active.name, isSelf: active.relation === "me" } : undefined} />;
}
