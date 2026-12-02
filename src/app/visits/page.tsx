import { redirect } from "next/navigation";
import VisitsView from "@/components/VisitsView";
import { currentUserId } from "@/lib/session";
import { getVisitStore } from "@/lib/visit-store";

export const dynamic = "force-dynamic";

export default async function VisitsPage() {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  return <VisitsView visits={await getVisitStore().list(uid)} />;
}
