import "server-only";
import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel rejects request bodies over about 4.5 MB
export type CleanPhoto = { main: Buffer; thumb: Buffer };
export type PhotoResult = ({ ok: true } & CleanPhoto) | { ok: false; error: "photo_invalid" | "photo_too_large" };

/**
 * Never trusts the browser. The file type is read from the bytes, then the image is decoded and
 * re-encoded. Re-encoding drops EXIF data such as GPS location and any hidden payload.
 */
export async function cleanPhoto(file: File): Promise<PhotoResult> {
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: "photo_too_large" };
  const input = Buffer.from(await file.arrayBuffer());
  if (input.length > MAX_UPLOAD_BYTES) return { ok: false, error: "photo_too_large" };
  try {
    const opts = { limitInputPixels: 40_000_000, failOn: "error" as const }; // blocks decompression bombs
    const meta = await sharp(input, opts).metadata();
    if (meta.format !== "jpeg" && meta.format !== "png") return { ok: false, error: "photo_invalid" };
    const base = sharp(input, opts).rotate().flatten({ background: "#ffffff" }); // apply orientation, remove transparency
    const [main, thumb] = await Promise.all([
      base.clone().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer(),
      base.clone().resize({ width: 320, height: 320, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer(),
    ]);
    return { ok: true, main, thumb };
  } catch {
    return { ok: false, error: "photo_invalid" };
  }
}
