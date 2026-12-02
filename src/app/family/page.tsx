import { redirect } from "next/navigation";
import FamilyView from "@/components/FamilyView";
import { getActiveProfileContext } from "@/lib/active-profile";
import { currentUserId } from "@/lib/session";
import { getVisitStore } from "@/lib/visit-store";

export const dynamic = "force-dynamic";

export default async function FamilyPage() {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const { profiles } = await getActiveProfileContext(uid);
  const store = getVisitStore();

  const entries = await Promise.all(
    profiles.map(async (p) => {
      const key = p.relation === "me" ? "me" : p.id;
      const list = await store.list(uid, p.relation === "me" ? null : p.id);
      return [key, list.length] as const;
    }),
  );

  return <FamilyView profiles={profiles} visitCounts={Object.fromEntries(entries)} />;
}
