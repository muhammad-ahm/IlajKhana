import { NextResponse } from "next/server";
import { buildPatientExportJson } from "@/lib/export-data";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const uid = await currentUserId();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const json = await buildPatientExportJson(uid);
  if (!json) return NextResponse.json({ error: "not_found" }, { status: 404 });

  return new NextResponse(json, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ilajkhana-my-data.json"',
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
