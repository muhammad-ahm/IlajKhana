import PrivacyView from "@/components/PrivacyView";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const uid = await currentUserId();
  return <PrivacyView signedIn={Boolean(uid)} />;
}
