import "server-only";
import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel rejects request bodies over about 4.5 MB
export const MAX_PDF_REPORT_BYTES = 1024 * 1024; // 1 MB PDF cap matching design spec
export type CleanPhoto = { main: Buffer; thumb: Buffer };
export type PhotoResult = ({ ok: true } & CleanPhoto) | { ok: false; error: "photo_invalid" | "photo_too_large" };
export type ReportResult =
  | { ok: true; kind: "img" | "pdf"; buffer: Buffer; name: string }
  | { ok: false; error: "report_invalid" | "report_too_large" };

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

function safeReportName(raw: string, fallback: string): string {
  const base = raw.replace(/[\\/\0\r\n]+/g, "_").trim().slice(0, 120);
  return base || fallback;
}

/** Validates PDF magic bytes (up to 1 MB) or cleans JPG/PNG images through cleanPhoto (4 MB cap). */
export async function cleanReportFile(file: File): Promise<ReportResult> {
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: "report_too_large" };
  const input = Buffer.from(await file.arrayBuffer());
  if (input.length > MAX_UPLOAD_BYTES) return { ok: false, error: "report_too_large" };

  if (input.subarray(0, 5).toString("ascii") === "%PDF-") {
    if (input.length > MAX_PDF_REPORT_BYTES) return { ok: false, error: "report_too_large" };
    return { ok: true, kind: "pdf", buffer: input, name: safeReportName(file.name, "report.pdf") };
  }

  const cleaned = await cleanPhoto(file);
  if (!cleaned.ok) {
    return { ok: false, error: cleaned.error === "photo_too_large" ? "report_too_large" : "report_invalid" };
  }
  const stem = file.name.replace(/\.[^.]+$/, "");
  return { ok: true, kind: "img", buffer: cleaned.main, name: safeReportName(`${stem || "report"}.jpg`, "report.jpg") };
}
