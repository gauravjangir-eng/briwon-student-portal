import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";

const DARK = rgb(0x24 / 255, 0x48 / 255, 0x79 / 255);
const LIGHT = rgb(0x4c / 255, 0x89 / 255, 0xc8 / 255);
const INK = rgb(0.06, 0.11, 0.18);
const MUTED = rgb(0.36, 0.42, 0.5);

function centered(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = INK) {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: (page.getWidth() - w) / 2, y, size, font, color });
}

// Brand mark from components/layout/brand.tsx (40x40 SVG units)
const MARK_B = "M11 10h10.5c4.4 0 7 2.2 7 5.6 0 2.3-1.3 3.9-3.3 4.6 2.6.6 4.3 2.5 4.3 5.2 0 3.8-2.9 6.1-7.6 6.1H11V10Zm5.2 4.3v4.4h4.6c1.6 0 2.6-.8 2.6-2.2s-1-2.2-2.6-2.2h-4.6Zm0 8.4v4.9h5.2c1.8 0 2.9-.9 2.9-2.5s-1.1-2.4-2.9-2.4h-5.2Z";
const MARK_BOX = "M11 0h18a11 11 0 0 1 11 11v18a11 11 0 0 1-11 11H11A11 11 0 0 1 0 29V11A11 11 0 0 1 11 0Z";

/** Draws the brand mark with its top-left corner at (x, y), `size` points wide. */
function drawMark(page: PDFPage, x: number, y: number, size: number, onDark: boolean) {
  const scale = size / 40;
  page.drawSvgPath(MARK_BOX, { x, y, scale, color: onDark ? rgb(1, 1, 1) : DARK });
  page.drawSvgPath(MARK_B, { x, y, scale, color: onDark ? DARK : rgb(1, 1, 1) });
  page.drawCircle({ x: x + 31 * scale, y: y - 10 * scale, size: 3.2 * scale, color: LIGHT });
}

/** Largest font size (up to `max`) at which `text` fits in `maxWidth`, so long names never run off the page. */
const fitSize = (font: PDFFont, text: string, max: number, maxWidth: number) => Math.max(12, Math.min(max, (max * maxWidth) / Math.max(1, font.widthOfTextAtSize(text, max))));

/** pdf-lib standard fonts are WinAnsi only: strip characters they cannot encode. */
const safe = (s: string) => s.normalize("NFKD").replace(/[^\x20-\x7E -ÿ]/g, "");

export async function certificatePdf(c: {
  academy: string; studentName: string; studentCode: string; courseName: string; completionDate: string;
  certificateNumber: string; grade: string; signatoryName: string; signatoryTitle: string; verifyUrl: string; issuedDate: string;
}) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Certificate ${c.certificateNumber}`);
  doc.setAuthor(c.academy);
  const page = doc.addPage([842, 595]);
  const serif = await doc.embedFont(StandardFonts.TimesRomanBold);
  const serifItalic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const sansBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const { width, height } = page.getSize();

  page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 18, y: 18, width: width - 36, height: height - 36, borderColor: DARK, borderWidth: 3 });
  page.drawRectangle({ x: 28, y: 28, width: width - 56, height: height - 56, borderColor: LIGHT, borderWidth: 1 });
  page.drawRectangle({ x: 28, y: height - 110, width: width - 56, height: 82, color: DARK });
  // Header: brand mark + academy name, centred as one group
  const title = safe(c.academy).toUpperCase();
  const markSize = 40, gap = 14;
  const groupW = markSize + gap + sansBold.widthOfTextAtSize(title, 22);
  const gx = (width - groupW) / 2;
  drawMark(page, gx, height - 42, markSize, true);
  page.drawText(title, { x: gx + markSize + gap, y: height - 70, size: 22, font: sansBold, color: rgb(1, 1, 1) });
  page.drawText("EXCELLENCE IN PRACTICAL LEARNING", { x: gx + markSize + gap, y: height - 86, size: 8, font: sans, color: rgb(0.8, 0.88, 0.97) });

  centered(page, "Certificate of Completion", height - 165, serif, 34, DARK);
  centered(page, "This is to certify that", height - 200, serifItalic, 14, MUTED);
  centered(page, safe(c.studentName), height - 245, serif, fitSize(serif, safe(c.studentName), 36, width - 160), INK);
  page.drawLine({ start: { x: width / 2 - 200, y: height - 255 }, end: { x: width / 2 + 200, y: height - 255 }, thickness: 1, color: LIGHT });
  centered(page, `Student ID ${c.studentCode}`, height - 272, sans, 10, MUTED);
  centered(page, "has successfully completed the course", height - 300, serifItalic, 14, MUTED);
  centered(page, safe(c.courseName), height - 335, serif, fitSize(serif, safe(c.courseName), 24, width - 160), DARK);
  centered(page, `with the grade of ${c.grade}`, height - 362, sansBold, 13, LIGHT);

  // Footer: details, QR, signature
  const fy = 95;
  page.drawText("Completion date", { x: 70, y: fy + 42, size: 8, font: sans, color: MUTED });
  page.drawText(c.completionDate, { x: 70, y: fy + 29, size: 11, font: sansBold, color: INK });
  page.drawText("Issued on", { x: 70, y: fy + 11, size: 8, font: sans, color: MUTED });
  page.drawText(c.issuedDate, { x: 70, y: fy - 2, size: 11, font: sansBold, color: INK });
  page.drawText("Certificate no.", { x: 70, y: fy - 20, size: 8, font: sans, color: MUTED });
  page.drawText(c.certificateNumber, { x: 70, y: fy - 33, size: 11, font: sansBold, color: INK });

  const qr = await QRCode.toBuffer(c.verifyUrl, { margin: 1, width: 240, color: { dark: "#244879", light: "#ffffff" } });
  const qrImg = await doc.embedPng(qr);
  page.drawImage(qrImg, { x: width / 2 - 45, y: fy - 26, width: 90, height: 90 });
  centered(page, "Scan to verify", fy - 38, sans, 8, MUTED);

  page.drawLine({ start: { x: width - 270, y: fy + 10 }, end: { x: width - 70, y: fy + 10 }, thickness: 1, color: INK });
  page.drawText(safe(c.signatoryName), { x: width - 270, y: fy - 6, size: 11, font: sansBold, color: INK });
  page.drawText(safe(c.signatoryTitle), { x: width - 270, y: fy - 20, size: 9, font: sans, color: MUTED });
  centered(page, `Verify at ${safe(c.verifyUrl)}`, 38, sans, 7, MUTED);
  return doc.save();
}

export async function receiptPdf(r: {
  academy: string; receiptNumber: string; paidOn: string; studentName: string; studentCode: string; course: string;
  amount: string; method: string; reference: string; totalFee: string; paidToDate: string; balance: string; recordedAt: string;
}) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Receipt ${r.receiptNumber}`);
  const page = doc.addPage([595, 842]);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: height - 110, width, height: 110, color: DARK });
  page.drawText(safe(r.academy), { x: 48, y: height - 60, size: 22, font: bold, color: rgb(1, 1, 1) });
  page.drawText("PAYMENT RECEIPT", { x: 48, y: height - 84, size: 10, font: sans, color: rgb(0.8, 0.88, 0.97) });
  page.drawText(r.receiptNumber, { x: width - 48 - bold.widthOfTextAtSize(r.receiptNumber, 12), y: height - 70, size: 12, font: bold, color: rgb(1, 1, 1) });

  let y = height - 160;
  const row = (k: string, v: string, strong = false) => {
    page.drawText(k, { x: 48, y, size: 10, font: sans, color: MUTED });
    page.drawText(safe(v), { x: 220, y, size: strong ? 13 : 11, font: strong ? bold : sans, color: INK });
    y -= 28;
  };
  row("Received from", r.studentName, true);
  row("Student ID", r.studentCode);
  row("Course", r.course);
  row("Payment date", r.paidOn);
  row("Amount received", r.amount, true);
  row("Payment method", r.method);
  row("Reference no.", r.reference || "-");
  y -= 10;
  page.drawLine({ start: { x: 48, y: y + 14 }, end: { x: width - 48, y: y + 14 }, thickness: 0.5, color: LIGHT });
  row("Total course fee", r.totalFee);
  row("Paid to date", r.paidToDate);
  row("Balance remaining", r.balance, true);
  page.drawText(`Recorded ${r.recordedAt}. This is a computer-generated receipt and does not require a signature.`, { x: 48, y: 60, size: 8, font: sans, color: MUTED });
  return doc.save();
}

/** A simple landscape table report (A4). Columns share the width; long text is cut with "…". */
export async function tablePdf(t: { title: string; subtitle: string; headers: string[]; rows: string[][]; footer: string }) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 842, H = 595, M = 32, size = 7.5, lineH = 13;
  const colW = (W - 2 * M) / Math.max(1, t.headers.length);
  const fit = (s: string, f: PDFFont) => {
    let v = safe(s);
    if (f.widthOfTextAtSize(v, size) <= colW - 6) return v;
    while (v.length > 1 && f.widthOfTextAtSize(v + "...", size) > colW - 6) v = v.slice(0, -1);
    return v + "...";
  };
  let page = doc.addPage([W, H]);
  let y = 0;
  let n = 0;
  const header = () => {
    page.drawRectangle({ x: 0, y: H - 50, width: W, height: 50, color: DARK });
    drawMark(page, M, H - 9, 32, true);
    page.drawText(safe(t.title), { x: M + 42, y: H - 28, size: 14, font: bold, color: rgb(1, 1, 1) });
    page.drawText(safe(t.subtitle), { x: M + 42, y: H - 42, size: 8, font, color: rgb(0.85, 0.9, 1) });
    y = H - 70;
    page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: lineH, color: rgb(0.93, 0.95, 0.98) });
    t.headers.forEach((h, i) => page.drawText(fit(h.replace(/_/g, " "), bold), { x: M + 3 + i * colW, y, size, font: bold, color: INK }));
    y -= lineH;
  };
  const footer = () => page.drawText(safe(`${t.footer} · page ${doc.getPageCount()}`), { x: M, y: 16, size: 7, font, color: MUTED });
  header();
  for (const r of t.rows) {
    if (y < 34) { footer(); page = doc.addPage([W, H]); header(); }
    if (n++ % 2 === 1) page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: lineH, color: rgb(0.98, 0.985, 0.99) });
    r.forEach((c, i) => page.drawText(fit(c, font), { x: M + 3 + i * colW, y, size, font, color: INK }));
    y -= lineH;
  }
  if (!t.rows.length) page.drawText("No records.", { x: M, y, size: 9, font, color: MUTED });
  footer();
  return doc.save();
}
