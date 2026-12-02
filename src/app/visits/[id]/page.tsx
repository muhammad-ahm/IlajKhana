import { notFound, redirect } from "next/navigation";
import VisitDetail from "@/components/VisitDetail";
import { currentUserId } from "@/lib/session";
import { getVisitStore } from "@/lib/visit-store";
import { idSchema } from "@/lib/visit-validation";

export const dynamic = "force-dynamic";

export default async function VisitPage({ params }: { params: Promise<{ id: string }> }) {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const visit = await getVisitStore().get(uid, id); // only returns the signed-in user's own visit
  if (!visit) notFound();
  return <VisitDetail visit={visit} />;
}
