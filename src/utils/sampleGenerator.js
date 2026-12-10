import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const SAMPLE_ORDERS = [
  { sku: "KURTI-BLK-M", size: "M", qty: 1, courier: "Valmo", mode: "COD", amount: 449, buyer: "Anitha R.", city: "Salem, TN 636001" },
  { sku: "JEANS-BLU-L", size: "L", qty: 1, courier: "Delhivery", mode: "PREPAID", amount: 799, buyer: "Karthik S.", city: "Coimbatore, TN 641001" },
  { sku: "KURTI-BLK-M", size: "M", qty: 2, courier: "Valmo", mode: "COD", amount: 898, buyer: "Priya M.", city: "Madurai, TN 625001" },
  { sku: "CASE-IP15-CLR", size: "STD", qty: 1, courier: "XpressBees", mode: "COD", amount: 249, buyer: "Vignesh K.", city: "Chennai, TN 600042" },
  { sku: "JEANS-BLU-L", size: "L", qty: 1, courier: "Valmo", mode: "COD", amount: 799, buyer: "Deepa N.", city: "Erode, TN 638001" },
  { sku: "TEE-OVS-XL", size: "XL", qty: 1, courier: "Delhivery", mode: "PREPAID", amount: 549, buyer: "Arjun P.", city: "Bengaluru, KA 560034" },
  { sku: "KURTI-BLK-M", size: "M", qty: 1, courier: "XpressBees", mode: "COD", amount: 449, buyer: "Swathi V.", city: "Trichy, TN 620001" },
  { sku: "CASE-IP15-CLR", size: "STD", qty: 3, courier: "Delhivery", mode: "PREPAID", amount: 747, buyer: "Manoj T.", city: "Hyderabad, TS 500081" },
  { sku: "TEE-OVS-XL", size: "XL", qty: 1, courier: "Valmo", mode: "COD", amount: 549, buyer: "Kavya D.", city: "Vellore, TN 632001" },
  { sku: "JEANS-BLU-L", size: "L", qty: 2, courier: "XpressBees", mode: "COD", amount: 1598, buyer: "Rohan B.", city: "Pune, MH 411001" },
  { sku: "KURTI-BLK-M", size: "M", qty: 1, courier: "Delhivery", mode: "PREPAID", amount: 449, buyer: "Meena L.", city: "Kochi, KL 682001" },
  { sku: "CASE-IP15-CLR", size: "STD", qty: 1, courier: "Valmo", mode: "COD", amount: 249, buyer: "Surya G.", city: "Hosur, TN 635109" },
];

const PLATFORM_BRANDING = {
  meesho: { header: "MEESHO SHIPPING LABEL", courierOverride: null, orderPrefix: "Sub Order No: MSH" },
  flipkart: { header: "FLIPKART / SHOPSY LABEL", courierOverride: "E-Kart", orderPrefix: "Order Item ID: FKP" },
  amazon: { header: "AMAZON EASY SHIP LABEL", courierOverride: "ATS Easy Ship", orderPrefix: "ASIN Order: AMZ" },
  shiprocket: { header: "SHIPROCKET D2C LABEL", courierOverride: null, orderPrefix: "AWB# SRK" },
};

export async function generateSampleLabelPdf(platformKey = "meesho") {
  const effectiveKey = platformKey === "auto" ? "meesho" : platformKey;
  const brand = PLATFORM_BRANDING[effectiveKey] || PLATFORM_BRANDING.meesho;

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  SAMPLE_ORDERS.forEach((ord, idx) => {
    // Standard messy A4 page (595 x 842 pt)
    const page = pdfDoc.addPage([595, 842]);
    const courierName = brand.courierOverride && idx % 2 === 0 ? brand.courierOverride : ord.courier;
    const awb = `AWB${effectiveKey.slice(0, 3).toUpperCase()}2026${String(1040 + idx * 17)}`;

    // === TOP HALF: ACTUAL SHIPPING LABEL (y: 430 -> 815) ===
    page.drawRectangle({
      x: 34,
      y: 432,
      width: 527,
      height: 382,
      borderColor: rgb(0.12, 0.14, 0.18),
      borderWidth: 1.5,
      color: rgb(1, 1, 1),
    });

    // Header band inside label
    page.drawRectangle({
      x: 34,
      y: 772,
      width: 527,
      height: 42,
      color: rgb(0.08, 0.1, 0.14),
    });

    page.drawText(brand.header, { x: 48, y: 787, size: 12, font: bold, color: rgb(1, 1, 1) });
    page.drawText(`${ord.mode} | Rs.${ord.amount}`, {
      x: 420,
      y: 787,
      size: 12,
      font: bold,
      color: rgb(0.98, 0.75, 0.14),
    });

    // Courier & AWB row
    page.drawText(`Courier: ${courierName}`, { x: 48, y: 748, size: 13, font: bold, color: rgb(0.08, 0.08, 0.1) });
    page.drawText(`AWB: ${awb}`, { x: 350, y: 748, size: 11, font: bold, color: rgb(0.15, 0.15, 0.2) });

    // Simulated crisp barcode bars
    for (let b = 0; b < 58; b++) {
      const barW = (b * 7 + idx) % 3 === 0 ? 3 : 1.5;
      page.drawRectangle({
        x: 48 + b * 6.4,
        y: 690,
        width: barW,
        height: 44,
        color: rgb(0.06, 0.06, 0.08),
      });
    }
    page.drawText(awb, { x: 185, y: 676, size: 9, font, color: rgb(0.25, 0.25, 0.3) });

    // Divider
    page.drawLine({
      start: { x: 34, y: 664 },
      end: { x: 561, y: 664 },
      thickness: 1,
      color: rgb(0.8, 0.82, 0.86),
    });

    // Customer Shipping Address
    page.drawText("SHIP TO:", { x: 48, y: 644, size: 9, font: bold, color: rgb(0.4, 0.42, 0.48) });
    page.drawText(ord.buyer, { x: 48, y: 626, size: 13, font: bold, color: rgb(0.05, 0.05, 0.08) });
    page.drawText(`42 Cross Street, Main Market Road`, { x: 48, y: 608, size: 10, font, color: rgb(0.2, 0.2, 0.24) });
    page.drawText(ord.city, { x: 48, y: 592, size: 11, font: bold, color: rgb(0.1, 0.1, 0.14) });

    // Right side Return Address
    page.drawText("RETURN IF UNDELIVERED:", { x: 330, y: 644, size: 8.5, font: bold, color: rgb(0.4, 0.42, 0.48) });
    page.drawText("Solstice Demo Apparel Hub", { x: 330, y: 626, size: 10, font: bold, color: rgb(0.12, 0.12, 0.16) });
    page.drawText("Industrial Estate, Salem, TN", { x: 330, y: 610, size: 9.5, font, color: rgb(0.25, 0.25, 0.3) });
    page.drawText(`${brand.orderPrefix}-${88001 + idx}`, { x: 330, y: 592, size: 9, font, color: rgb(0.3, 0.3, 0.36) });

    // Product SKU Box inside Label
    page.drawRectangle({
      x: 48,
      y: 452,
      width: 499,
      height: 116,
      color: rgb(0.96, 0.97, 0.98),
      borderColor: rgb(0.82, 0.84, 0.88),
      borderWidth: 1,
    });

    page.drawText("PRODUCT DETAILS (PACKING REFERENCE)", {
      x: 60,
      y: 548,
      size: 9,
      font: bold,
      color: rgb(0.35, 0.38, 0.45),
    });
    page.drawText(`SKU: ${ord.sku}`, { x: 60, y: 520, size: 14, font: bold, color: rgb(0.05, 0.05, 0.08) });
    page.drawText(`Size: ${ord.size}`, { x: 290, y: 520, size: 12, font: bold, color: rgb(0.12, 0.14, 0.18) });
    page.drawText(`Qty: ${ord.qty}`, { x: 430, y: 520, size: 14, font: bold, color: rgb(0.75, 0.12, 0.24) });
    page.drawText(`Page ${idx + 1} of ${SAMPLE_ORDERS.length} (Unsorted Raw A4 Export)`, {
      x: 60,
      y: 472,
      size: 9,
      font,
      color: rgb(0.45, 0.48, 0.54),
    });

    // === BOTTOM HALF: UNWANTED TAX INVOICE & WASTE WHITESPACE (y: 60 -> 395) ===
    page.drawLine({
      start: { x: 34, y: 406 },
      end: { x: 561, y: 406 },
      thickness: 1,
      dashArray: [5, 4],
      color: rgb(0.65, 0.68, 0.72),
    });

    page.drawText("TAX INVOICE (Original For Recipient)", {
      x: 48,
      y: 382,
      size: 12,
      font: bold,
      color: rgb(0.25, 0.28, 0.34),
    });
    page.drawText(`Invoice No: INV-2026-${500 + idx}   |   GSTIN: 33AABCS1429B1Z5`, {
      x: 48,
      y: 356,
      size: 9.5,
      font,
      color: rgb(0.4, 0.42, 0.48),
    });
    page.drawText(`Item: ${ord.sku} (Qty ${ord.qty})   |   Taxable Value: Rs.${Math.round(ord.amount * 0.88)}   |   Total: Rs.${ord.amount}`, {
      x: 48,
      y: 334,
      size: 9.5,
      font,
      color: rgb(0.4, 0.42, 0.48),
    });
    page.drawText("This lower invoice half + empty A4 whitespace is automatically sliced off by SOLSTICE.", {
      x: 48,
      y: 296,
      size: 9,
      font,
      color: rgb(0.55, 0.58, 0.64),
    });
  });

  const pdfBytes = await pdfDoc.save();
  return new File([pdfBytes], `sample_${effectiveKey}_12_raw_labels.pdf`, {
    type: "application/pdf",
  });
}