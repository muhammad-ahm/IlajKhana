import { redirect } from "next/navigation";
import VisitForm from "@/components/VisitForm";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function NewVisit() {
  if (!(await currentUserId())) redirect("/login");
  return <VisitForm />;
}
