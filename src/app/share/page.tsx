import { redirect } from "next/navigation";
import ShareView from "@/components/ShareView";
import { getActiveProfileContext } from "@/lib/active-profile";
import { getRecordsStore } from "@/lib/records-store";
import { currentUserId } from "@/lib/session";
import { getVisitStore } from "@/lib/visit-store";

export const dynamic = "force-dynamic";

export default async function SharePage() {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const { active, profileId } = await getActiveProfileContext(uid);
  const records = getRecordsStore();
  const [visits, passes, accessLog] = await Promise.all([
    getVisitStore().list(uid, profileId),
    records.listSharePasses(uid),
    records.listShareLog(uid),
  ]);
  return (
    <ShareView
      visits={visits}
      passes={passes}
      accessLog={accessLog}
      initialNow={Date.now()}
      activeProfile={active ? { name: active.name, isSelf: active.relation === "me" } : undefined}
    />
  );
}
