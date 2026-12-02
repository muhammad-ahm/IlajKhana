import "server-only";

import { createCipheriv, createHash, createHmac, randomBytes, randomInt } from "node:crypto";

// Sprint 1 runs this in TypeScript. In Sprint 2 the same functions move to the Rust service.

const warned = new Set<string>();
const hasDatabase = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

export function secretKey(name: string): Buffer {
  const hex = process.env[name];
  if (hex && /^[0-9a-f]{64}$/i.test(hex)) return Buffer.from(hex, "hex");
  // Local development without a database: fall back to a fixed built-in key so the app simply works.
  // That key is public (it is in this file), so it is never used in production or next to a real database.
  if (process.env.NODE_ENV !== "production" && !hasDatabase()) {
    if (!warned.has(name)) {
      warned.add(name);
      console.warn(`[dev] ${name} is missing or invalid. Using a built-in development key. Set a real one before connecting a database or deploying.`);
    }
    return createHash("sha256").update(`ilajkhana-dev-key:${name}`).digest();
  }
  throw new Error(`${name} must be 64 hex characters (generate one with: openssl rand -hex 32)`);
}

/** Keyed hash used only to detect duplicate CNICs. A plain hash is brute-forceable. */
export const cnicHmac = (cnic: string) => createHmac("sha256", secretKey("CNIC_HMAC_KEY")).update(cnic).digest("hex");

/** AES-256-GCM. Output = base64(iv | tag | ciphertext). */
export function encryptCnic(cnic: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secretKey("CNIC_ENC_KEY"), iv);
  const ct = Buffer.concat([c.update(cnic, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}

export const maskCnic = (cnic: string) => `*****-*******-${cnic[12]}`;

// IlajKhana ID: IK-XXXX-XXXX, random, no I/L/O, last character is a check character.
const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const check = (body: string) => A[[...body].reduce((s, ch, i) => s + (i + 1) * A.indexOf(ch), 0) % A.length];

export function newIlajkhanaId(): string {
  let body = "";
  for (let i = 0; i < 7; i++) body += A[randomInt(A.length)];
  const full = body + check(body);
  return `IK-${full.slice(0, 4)}-${full.slice(4)}`;
}

export function isValidIlajkhanaId(id: string): boolean {
  const m = /^(?:IK|MT)-([A-HJKMNP-Z2-9]{4})-([A-HJKMNP-Z2-9]{4})$/.exec(id);
  if (!m) return false;
  const full = m[1] + m[2];
  return check(full.slice(0, 7)) === full[7];
}

// Aliases for backwards compatibility
export const newMeditrailId = newIlajkhanaId;
export const isValidMeditrailId = isValidIlajkhanaId;
