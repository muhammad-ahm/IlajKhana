import { NextResponse } from "next/server";
import { secretKey } from "@/lib/crypto";
import { adminClient, hasSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** Health probe for Vercel / uptime checks. Never returns secrets or internal error details. */
export async function GET() {
  try {
    secretKey("CNIC_HMAC_KEY");
    secretKey("CNIC_ENC_KEY");
    secretKey("SESSION_SECRET");

    if (process.env.NODE_ENV === "production" && (process.env.OTP_PROVIDER ?? "dev") === "dev") {
      return NextResponse.json({ ok: false }, { status: 503 });
    }

    if (hasSupabase()) {
      const { error } = await adminClient().from("profiles").select("id").limit(1);
      if (error) return NextResponse.json({ ok: false }, { status: 503 });
    }

    return NextResponse.json(
      { ok: true, mode: hasSupabase() ? "supabase" : "memory" },
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
