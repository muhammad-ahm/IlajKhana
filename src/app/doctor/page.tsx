import DoctorView from "@/components/DoctorView";
import { getRecordsStore } from "@/lib/records-store";
import { passTokenSchema } from "@/lib/records-validation";

export const dynamic = "force-dynamic";

export default async function DoctorPage({ searchParams }: { searchParams: Promise<{ pass?: string }> }) {
  const { pass } = await searchParams;
  const parsed = pass ? passTokenSchema.safeParse(pass) : null;
  const data = parsed?.success ? await getRecordsStore().getDoctorView(parsed.data) : null;
  return <DoctorView data={data} initialNow={Date.now()} />;
}
