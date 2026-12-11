import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { PLATFORMS, detectPlatformFromText, extractOrderMetadata } from "../platforms/adapters";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const THERMAL_4X6 = { width: 288, height: 432 };
const A4_SHEET = { width: 595, height: 842 };

export async function preFlightCheckPdfs(files, selectedPlatform = "auto") {
  const findings = {
    totalFiles: files.length,
    totalPages: 0,
    detectedPlatforms: [],
    warnings: [],
    blockingError: "",
    suggestedPlatform: null,
  };

  const foundSet = new Set();

  for (const file of files) {
    try {
      const rawBuffer = await file.arrayBuffer();
      const masterBytes = new Uint8Array(rawBuffer);
      const loadingTask = pdfjsLib.getDocument({ data: masterBytes.slice() });
      const pdfJsDoc = await loadingTask.promise;
      const numPages = pdfJsDoc.numPages;
      findings.totalPages += numPages;

      const firstPage = await pdfJsDoc.getPage(1);
      const viewport = firstPage.getViewport({ scale: 1.0 });
      const textContent = await firstPage.getTextContent();
      const fullText = (textContent.items || []).map((it) => it.str || "").join(" ");

      const isAlready4x6 =
        (Math.abs(viewport.width - 288) < 28 && Math.abs(viewport.height - 432) < 28) ||
        (Math.abs(viewport.width - 432) < 28 && Math.abs(viewport.height - 288) < 28);

      if (isAlready4x6) {
        findings.warnings.push(
          `${file.name} already looks like a 4×6 thermal label — verify preview before re-slicing.`
        );
      }

      if (fullText.trim().length < 25) {
        findings.warnings.push(
          `${file.name} has very little text (likely scanned image) — anchor auto-cut will use fallback ratio.`
        );
      }

      const detected = detectPlatformFromText(fullText);
      if (detected !== "unknown") {
        foundSet.add(detected);
      } else if (fullText.trim().length >= 25) {
        findings.warnings.push(
          `${file.name} does not match standard Meesho/Flipkart/Amazon/Shiprocket keywords — verify it is a shipping label.`
        );
      }
    } catch (err) {
      const msg = String(err?.message || "").toLowerCase();
      if (msg.includes("password") || msg.includes("encrypt")) {
        findings.blockingError = `${file.name} is password-protected. Unlock the PDF before uploading.`;
      } else {
        findings.blockingError = `${file.name} appears corrupted or unreadable as a PDF.`;
      }
      return findings;
    }
  }

  findings.detectedPlatforms = Array.from(foundSet);

  if (
    selectedPlatform !== "auto" &&
    findings.detectedPlatforms.length === 1 &&
    findings.detectedPlatforms[0] !== selectedPlatform
  ) {
    const actual = findings.detectedPlatforms[0];
    findings.suggestedPlatform = actual;
    findings.warnings.unshift(
      `You selected ${selectedPlatform.toUpperCase()}, but this PDF looks like ${actual.toUpperCase()}.`
    );
  }

  return findings;
}

async function inspectSourceFile(file, selectedPlatform, onProgress) {
  const rawBuffer = await file.arrayBuffer();
  const masterBytes = new Uint8Array(rawBuffer);

  const loadingTask = pdfjsLib.getDocument({ data: masterBytes.slice() });
  const pdfJsDoc = await loadingTask.promise;
  const numPages = pdfJsDoc.numPages;

  const analyzedPages = [];
  let resolvedPlatform = selectedPlatform;

  for (let p = 1; p <= numPages; p++) {
    const page = await pdfJsDoc.getPage(p);
    const viewport = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();

    const items = textContent.items || [];
    const fullText = items.map((it) => it.str || "").join(" ");

    if (p === 1 && selectedPlatform === "auto") {
      const guessed = detectPlatformFromText(fullText);
      resolvedPlatform = guessed === "unknown" ? "meesho" : guessed;
    }

    const platformCfg = PLATFORMS[resolvedPlatform] || PLATFORMS.meesho;
    const meta = extractOrderMetadata(fullText, resolvedPlatform, p - 1);

    let invoiceAnchorY = null;
    for (const item of items) {
      const str = (item.str || "").trim();
      if (!str) continue;
      if ((platformCfg.invoiceAnchors || []).some((rx) => rx.test(str))) {
        const yPos = item.transform?.[5];
        if (typeof yPos === "number" && yPos > viewport.height * 0.15 && yPos < viewport.height * 0.78) {
          if (invoiceAnchorY === null || yPos > invoiceAnchorY) {
            invoiceAnchorY = yPos;
          }
        }
      }
    }

    const marginX = 24;
    const topY = viewport.height - 14;
    let bottomY =
      invoiceAnchorY !== null
        ? Math.min(viewport.height * 0.68, Math.max(viewport.height * 0.22, invoiceAnchorY + 28))
        : viewport.height * (platformCfg.defaultBottomRatio || 0.46);

    if (topY - bottomY < 160) {
      bottomY = viewport.height * 0.44;
    }

    analyzedPages.push({
      fileName: file.name,
      pageIndex: p - 1,
      pageWidth: viewport.width,
      pageHeight: viewport.height,
      cropBox: {
        left: marginX,
        bottom: bottomY,
        right: viewport.width - marginX,
        top: topY,
      },
      anchorMatched: invoiceAnchorY !== null,
      platform: resolvedPlatform,
      ...meta,
    });

    if (onProgress) {
      onProgress(`Analyzing ${file.name} — page ${p}/${numPages}`);
    }
  }

  return {
    bytes: masterBytes,
    platform: resolvedPlatform,
    pages: analyzedPages,
  };
}

function drawPickListPage(outDoc, skuSummary, courierSummary, totalLabels, layoutMode, font, bold) {
  const isThermal = layoutMode === "thermal";
  const dims = isThermal ? THERMAL_4X6 : A4_SHEET;
  const page = outDoc.addPage([dims.width, dims.height]);

  const pad = isThermal ? 16 : 36;
  const headerH = isThermal ? 48 : 66;

  page.drawRectangle({
    x: 0,
    y: dims.height - headerH,
    width: dims.width,
    height: headerH,
    color: rgb(0.04, 0.06, 0.11),
  });

  page.drawText("SOLSTICE DISPATCH PICK-LIST", {
    x: pad,
    y: dims.height - (isThermal ? 22 : 30),
    size: isThermal ? 11 : 16,
    font: bold,
    color: rgb(0.98, 0.75, 0.14),
  });

  const dateStr = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  page.drawText(`Total Orders: ${totalLabels}  |  Unique SKUs: ${skuSummary.length}  |  ${dateStr}`, {
    x: pad,
    y: dims.height - (isThermal ? 38 : 50),
    size: isThermal ? 7.5 : 10,
    font,
    color: rgb(0.85, 0.88, 0.94),
  });

  let cursorY = dims.height - headerH - (isThermal ? 20 : 28);
  const colSku = pad;
  const colSize = isThermal ? dims.width - 102 : dims.width - 190;
  const colQty = isThermal ? dims.width - 52 : dims.width - 96;

  page.drawText("SKU / PRODUCT", { x: colSku, y: cursorY, size: isThermal ? 7.5 : 10, font: bold, color: rgb(0.35, 0.38, 0.44) });
  page.drawText("SIZE", { x: colSize, y: cursorY, size: isThermal ? 7.5 : 10, font: bold, color: rgb(0.35, 0.38, 0.44) });
  page.drawText("QTY", { x: colQty, y: cursorY, size: isThermal ? 7.5 : 10, font: bold, color: rgb(0.35, 0.38, 0.44) });

  cursorY -= 6;
  page.drawLine({
    start: { x: pad, y: cursorY },
    end: { x: dims.width - pad, y: cursorY },
    thickness: 1,
    color: rgb(0.8, 0.82, 0.86),
  });

  cursorY -= isThermal ? 15 : 22;
  const rowStep = isThermal ? 17 : 24;
  const maxRows = isThermal ? 14 : 24;

  skuSummary.slice(0, maxRows).forEach((row) => {
    page.drawText(row.sku.slice(0, isThermal ? 20 : 34), {
      x: colSku,
      y: cursorY,
      size: isThermal ? 8.5 : 11,
      font: bold,
      color: rgb(0.08, 0.1, 0.14),
    });
    page.drawText(row.size || "-", {
      x: colSize,
      y: cursorY,
      size: isThermal ? 8 : 10.5,
      font,
      color: rgb(0.25, 0.28, 0.35),
    });
    page.drawText(`${row.totalQty} pcs`, {
      x: colQty,
      y: cursorY,
      size: isThermal ? 8.5 : 11,
      font: bold,
      color: rgb(0.06, 0.46, 0.43),
    });
    cursorY -= rowStep;
  });

  const boxH = isThermal ? 72 : 98;
  page.drawRectangle({
    x: pad,
    y: pad,
    width: dims.width - pad * 2,
    height: boxH,
    color: rgb(0.95, 0.96, 0.98),
    borderColor: rgb(0.82, 0.85, 0.9),
    borderWidth: 1,
  });

  page.drawText("COURIER HANDOVER COUNT", {
    x: pad + 10,
    y: pad + boxH - 16,
    size: isThermal ? 7.5 : 9.5,
    font: bold,
    color: rgb(0.3, 0.34, 0.4),
  });

  const courierLine = courierSummary.map((c) => `${c.courier}: ${c.count}`).join("   |   ");
  page.drawText(courierLine.slice(0, isThermal ? 48 : 88), {
    x: pad + 10,
    y: pad + boxH - (isThermal ? 36 : 44),
    size: isThermal ? 8.5 : 11,
    font: bold,
    color: rgb(0.08, 0.1, 0.15),
  });

  page.drawText("Generated 100% locally by SOLSTICE Dispatch Studio", {
    x: pad + 10,
    y: pad + 10,
    size: isThermal ? 6.5 : 8.5,
    font,
    color: rgb(0.48, 0.52, 0.58),
  });
}

async function renderPreviewThumbnails(pdfBytes, maxCount = 6) {
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
  const doc = await loadingTask.promise;
  const thumbs = [];
  const limit = Math.min(doc.numPages, maxCount);

  for (let i = 1; i <= limit; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 1.35 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx, viewport }).promise;
    thumbs.push({
      pageNumber: i,
      dataUrl: canvas.toDataURL("image/png"),
      width: canvas.width,
      height: canvas.height,
    });
  }
  return thumbs;
}

export async function processShippingLabels(files, options, onProgress) {
  const {
    platform = "auto",
    layoutMode = "thermal",
    sortMode = "courier_sku",
    includePickList = true,
  } = options;

  const t0 = performance.now();
  const sourceDocs = [];
  let allOrders = [];
  const detectedPlatforms = new Set();

  for (let fIdx = 0; fIdx < files.length; fIdx++) {
    const inspected = await inspectSourceFile(files[fIdx], platform, onProgress);
    const pdfLibSource = await PDFDocument.load(inspected.bytes);
    sourceDocs.push(pdfLibSource);
    detectedPlatforms.add(inspected.platform);

    inspected.pages.forEach((p) => {
      if (!p.isPureInvoice) {
        allOrders.push({ ...p, sourceDocIndex: fIdx });
      }
    });
  }

  if (allOrders.length === 0) {
    throw new Error("No valid shipping labels found in the uploaded PDF(s).");
  }

  if (sortMode === "courier_sku") {
    allOrders.sort(
      (a, b) =>
        a.courier.localeCompare(b.courier) ||
        a.sku.localeCompare(b.sku) ||
        b.qty - a.qty
    );
  } else if (sortMode === "sku_only") {
    allOrders.sort(
      (a, b) =>
        a.sku.localeCompare(b.sku) ||
        a.courier.localeCompare(b.courier) ||
        b.qty - a.qty
    );
  }

  const skuMap = new Map();
  const courierMap = new Map();
  let codCount = 0;
  let prepaidCount = 0;
  let anchorSuccessCount = 0;

  for (const ord of allOrders) {
    if (ord.paymentMode === "COD") codCount++;
    else prepaidCount++;
    if (ord.anchorMatched) anchorSuccessCount++;

    const skuKey = `${ord.sku}__${ord.size}`;
    if (!skuMap.has(skuKey)) {
      skuMap.set(skuKey, { sku: ord.sku, size: ord.size, orders: 0, totalQty: 0 });
    }
    const sEntry = skuMap.get(skuKey);
    sEntry.orders += 1;
    sEntry.totalQty += ord.qty;

    courierMap.set(ord.courier, (courierMap.get(ord.courier) || 0) + 1);
  }

  const skuSummary = Array.from(skuMap.values()).sort((a, b) => b.totalQty - a.totalQty);
  const courierSummary = Array.from(courierMap.entries())
    .map(([courier, count]) => ({ courier, count }))
    .sort((a, b) => b.count - a.count);

  if (onProgress) onProgress("Slicing invoices & compiling print-ready PDF...");
  const outDoc = await PDFDocument.create();
  const font = await outDoc.embedFont(StandardFonts.Helvetica);
  const bold = await outDoc.embedFont(StandardFonts.HelveticaBold);

  if (includePickList) {
    drawPickListPage(outDoc, skuSummary, courierSummary, allOrders.length, layoutMode, font, bold);
  }

  if (layoutMode === "thermal") {
    for (const ord of allOrders) {
      const srcPage = sourceDocs[ord.sourceDocIndex].getPage(ord.pageIndex);
      const embedded = await outDoc.embedPage(srcPage, ord.cropBox);

      const pad = 8;
      const targetW = THERMAL_4X6.width;
      const scale = (targetW - pad * 2) / embedded.width;
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      const targetH = Math.max(drawH + pad * 2, 220);

      const outPage = outDoc.addPage([targetW, targetH]);
      outPage.drawPage(embedded, {
        x: pad,
        y: (targetH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  } else {
    const pad = 14;
    const cellW = (A4_SHEET.width - pad * 3) / 2;
    const cellH = (A4_SHEET.height - pad * 3) / 2;
    const slots = [
      { x: pad, y: A4_SHEET.height - pad - cellH },
      { x: pad * 2 + cellW, y: A4_SHEET.height - pad - cellH },
      { x: pad, y: pad },
      { x: pad * 2 + cellW, y: pad },
    ];

    let currentSheet = null;
    for (let i = 0; i < allOrders.length; i++) {
      const slotIdx = i % 4;
      if (slotIdx === 0) {
        currentSheet = outDoc.addPage([A4_SHEET.width, A4_SHEET.height]);
      }
      const ord = allOrders[i];
      const srcPage = sourceDocs[ord.sourceDocIndex].getPage(ord.pageIndex);
      const embedded = await outDoc.embedPage(srcPage, ord.cropBox);

      const scale = Math.min(cellW / embedded.width, cellH / embedded.height);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      const slot = slots[slotIdx];

      currentSheet.drawPage(embedded, {
        x: slot.x + (cellW - drawW) / 2,
        y: slot.y + (cellH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  const finalBytes = await outDoc.save();
  if (onProgress) onProgress("Rendering live preview deck...");
  const previews = await renderPreviewThumbnails(finalBytes, 6);

  const elapsedMs = Math.round(performance.now() - t0);
  const blob = new Blob([finalBytes], { type: "application/pdf" });
  const downloadUrl = URL.createObjectURL(blob);

  return {
    downloadUrl,
    fileName: `SOLSTICE_${layoutMode === "thermal" ? "4x6_Thermal" : "A4_4Up"}_${allOrders.length}Orders.pdf`,
    totalOrders: allOrders.length,
    outputPages: outDoc.getPageCount(),
    detectedPlatforms: Array.from(detectedPlatforms),
    skuSummary,
    courierSummary,
    orders: allOrders,
    codCount,
    prepaidCount,
    anchorSuccessCount,
    elapsedMs,
    previews,
    includePickList,
    layoutMode,
  };
}