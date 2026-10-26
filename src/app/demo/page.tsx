import { notFound } from "next/navigation";
import DemoGuide from "@/components/DemoGuide";
import { DEMO_ENABLED } from "@/lib/demo";

export default function DemoPage() {
  if (!DEMO_ENABLED) notFound();
  return <DemoGuide />;
}
