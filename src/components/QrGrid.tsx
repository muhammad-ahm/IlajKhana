"use client";

const FINDERS = [
  [0, 0],
  [14, 0],
  [0, 14],
] as const;

const inFinder = (x: number, y: number) =>
  FINDERS.some(([a, c]) => {
    const u = x - a;
    const w = y - c;
    return u >= 0 && u < 7 && w >= 0 && w < 7 && (u % 6 === 0 || w % 6 === 0 || (u > 1 && u < 5 && w > 1 && w < 5));
  });

const inGap = (x: number, y: number) => FINDERS.some(([a, c]) => x >= a - 1 && x < a + 8 && y >= c - 1 && y < c + 8);

/** Deterministic 21x21 QR-style visual block matching IlajKhana_Design-main/js/app.js. */
export default function QrGrid({ seedKey = "ilajkhana" }: { seedKey?: string }) {
  let s = 7;
  for (let i = 0; i < seedKey.length; i++) s = (s * 31 + seedKey.charCodeAt(i)) & 0x7fffffff;

  const cells: boolean[] = [];
  for (let y = 0; y < 21; y++) {
    for (let x = 0; x < 21; x++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      cells.push(inFinder(x, y) || (!inGap(x, y) && s % 3 === 0));
    }
  }

  return (
    <div className="qr" aria-label="QR">
      {cells.map((dark, idx) => (
        <b key={idx} className={dark ? "k" : undefined} />
      ))}
    </div>
  );
}
