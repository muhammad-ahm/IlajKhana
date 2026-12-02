import { redirect } from "next/navigation";
import RemindersView from "@/components/RemindersView";
import { getRecordsStore } from "@/lib/records-store";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function RemindersPage() {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const records = getRecordsStore();
  const [reminders, channels] = await Promise.all([
    records.listReminders(uid),
    records.getReminderChannels(uid),
  ]);
  return <RemindersView initialReminders={reminders} initialChannels={channels} />;
}
