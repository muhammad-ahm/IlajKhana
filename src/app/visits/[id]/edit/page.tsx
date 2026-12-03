import { notFound, redirect } from "next/navigation";
import VisitForm from "@/components/VisitForm";
import { getActiveProfileContext } from "@/lib/active-profile";
import { currentUserId } from "@/lib/session";
import { getVisitStore } from "@/lib/visit-store";
import { idSchema } from "@/lib/visit-validation";

export const dynamic = "force-dynamic";

export default async function EditVisit({ params }: { params: Promise<{ id: string }> }) {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const store = getVisitStore();
  const { profileId } = await getActiveProfileContext(uid);
  const [visit, existingVisits] = await Promise.all([store.get(uid, id), store.list(uid, profileId)]);
  if (!visit) notFound();
  return <VisitForm visit={visit} existingVisits={existingVisits} />;
}
