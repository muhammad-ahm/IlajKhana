import { redirect } from "next/navigation";
import MeView from "@/components/MeView";
import { getStore } from "@/lib/identity-store";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Me() {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  const p = await getStore().findById(uid);
  if (!p) redirect("/login");
  const phone = `${p.phone.slice(0, 5)}*****${p.phone.slice(-2)}`; // +9230*****67
  return <MeView id={p.ilajkhanaId} name={p.fullName} phone={phone} cnic={p.cnicMask} />;
}
