import "server-only";

import { createCipheriv, createHmac, randomBytes, randomInt } from "node:crypto";

// Sprint 1 runs this in TypeScript. In Sprint 2 the same functions move to the Rust service.

export function secretKey(name: string): Buffer {
  const hex = process.env[name];
  if (!hex || !/^[0-9a-f]{64}$/i.test(hex)) throw new Error(`${name} must be 64 hex characters (openssl rand -hex 32)`);
  return Buffer.from(hex, "hex");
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
