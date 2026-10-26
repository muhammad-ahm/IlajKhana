import "server-only";

export interface OtpProvider {
  send(phone: string): Promise<void>;
  check(phone: string, code: string): Promise<boolean>;
}

const dev: OtpProvider = {
  async send(phone) { console.log(`[dev OTP] ${phone} -> 123456`); },
  async check(_phone, code) { return code === "123456"; },
};

// Story S1-2: add a real provider here (Supabase phone auth, local SMS gateway, or email fallback).
export function getOtpProvider(): OtpProvider {
  const name = process.env.OTP_PROVIDER ?? "dev";
  if (name === "dev") {
    if (process.env.NODE_ENV === "production") throw new Error("OTP_PROVIDER=dev is not allowed in production");
    return dev;
  }
  throw new Error(`OTP provider "${name}" is not wired yet`);
}
