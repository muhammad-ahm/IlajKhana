import { redirect } from "next/navigation";
import TimelineView from "@/components/TimelineView";
import { getActiveProfileContext } from "@/lib/active-profile";
import { getRecordsStore } from "@/lib/records-store";
import { currentUserId } from "@/lib/session";
import { getVisitStore } from "@/lib/visit-store";

export const dynamic = "force-dynamic";

export default async function TimelinePage() {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const { active, profileId } = await getActiveProfileContext(uid);
  const [visits, reminders] = await Promise.all([
    getVisitStore().list(uid, profileId),
    getRecordsStore().listReminders(uid),
  ]);
  return (
    <TimelineView
      visits={visits}
      reminders={reminders}
      activeProfile={active ? { name: active.name, isSelf: active.relation === "me" } : undefined}
    />
  );
}
