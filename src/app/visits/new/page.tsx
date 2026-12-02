import { redirect } from "next/navigation";
import VisitForm from "@/components/VisitForm";
import { getActiveProfileContext } from "@/lib/active-profile";
import { currentUserId } from "@/lib/session";
import { getVisitStore } from "@/lib/visit-store";

export const dynamic = "force-dynamic";

export default async function NewVisit() {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const { profileId } = await getActiveProfileContext(uid);
  const existingVisits = await getVisitStore().list(uid, profileId);
  return <VisitForm existingVisits={existingVisits} />;
}
