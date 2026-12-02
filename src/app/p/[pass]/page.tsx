import { redirect } from "next/navigation";

export default async function PassRedirectPage({ params }: { params: Promise<{ pass: string }> }) {
  const { pass } = await params;
  redirect(`/doctor?pass=${encodeURIComponent(pass)}`);
}
