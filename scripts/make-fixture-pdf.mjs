// Writes evals/fixtures/quote-gulf-medical.pdf: a one-page supplier quote with real text, no dependencies.
// Run: node scripts/make-fixture-pdf.mjs
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const lines = [
  [16, "Gulf Medical Supplies LLC"],
  [10, "Al Quoz Industrial 3, Dubai, UAE  |  TRN 100234567800003"],
  [10, ""],
  [14, "QUOTATION  GM-2291"],
  [10, "To: Oasis Clinics, procurement (Zeke)          Date: today"],
  [10, "Valid until: 14 days from date"],
  [10, ""],
  [11, "Item                                  Qty     Unit price (AED)    Line total (AED)"],
  [11, "Nitrile examination gloves, box/100   200     24.50               4,900.00"],
  [10, ""],
  [11, "Subtotal before VAT                                              4,900.00"],
  [11, "VAT 5%                                                             245.00"],
  [11, "Total incl. VAT                                                  5,145.00"],
  [10, ""],
  [10, "Delivery: all 200 boxes by Thursday, to Oasis Clinics, Jumeirah."],
  [10, "Payment terms: 30 days from invoice."],
];

const esc = (t) => t.replace(/[\\()]/g, (c) => `\\${c}`);
let y = 790;
const ops = ["BT", "/F1 10 Tf"];
for (const [size, text] of lines) {
  y -= size + 8;
  ops.push(`/F1 ${size} Tf`, `1 0 0 1 50 ${y} Tm`, `(${esc(text)}) Tj`);
}
ops.push("ET");
const content = ops.join("\n");

const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
  `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
];

let pdf = "%PDF-1.4\n";
const offsets = [];
objects.forEach((body, i) => {
  offsets.push(Buffer.byteLength(pdf, "latin1"));
  pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
});
const xref = Buffer.byteLength(pdf, "latin1");
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
for (const o of offsets) pdf += `${String(o).padStart(10, "0")} 00000 n \n`;
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

const out = resolve(import.meta.dirname, "../evals/fixtures/quote-gulf-medical.pdf");
writeFileSync(out, pdf, "latin1");
console.log(`wrote ${out} (${Buffer.byteLength(pdf, "latin1")} bytes)`);
