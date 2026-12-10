import * as XLSX from "xlsx";

const COLUMN_ALIASES = {
  orderId: [
    "sub order no", "sub_order_no", "order item id", "order id", "order_id",
    "amazon order id", "channel order id", "suborder", "awb", "shipment id"
  ],
  sku: [
    "supplier sku", "sku", "seller sku", "product sku", "fsn", "asin", "item sku", "sku code"
  ],
  status: [
    "live order status", "order status", "status", "return type", "shipment status", "event type"
  ],
  qty: [
    "quantity", "qty", "units", "item qty", "order qty"
  ],
  salePrice: [
    "final selling price", "listing price", "sale amount", "order value",
    "gross sales", "invoice amount", "item price", "mrp", "selling price"
  ],
  settlement: [
    "final settlement amount", "bank settlement value", "net settlement",
    "settlement amount", "total payout", "net payout", "remittance amount", "total"
  ],
  returnCharge: [
    "return shipping charge", "reverse shipping fee", "return fee",
    "return charge", "rto charge", "shipping deduction", "reverse logistics"
  ],
  shippingFee: [
    "shipping charge", "forward shipping fee", "shipping fee", "freight charge", "courier charge"
  ],
  claimAmount: [
    "compensation", "claims", "claim amount", "protection fund", "spf claim", "recovery"
  ],
};

function cleanHeader(h) {
  return String(h || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseMoney(val) {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (val == null || val === "") return 0;
  let str = String(val).trim();
  const isParenNeg = /^\(.*\)$/.test(str);
  str = str.replace(/[₹$,\s()]/g, "").replace(/^Rs\.?/i, "");
  const num = parseFloat(str);
  if (!Number.isFinite(num)) return 0;
  return isParenNeg ? -Math.abs(num) : num;
}

function detectPlatformFromHeaders(headers) {
  const joined = headers.join(" | ");
  if (joined.includes("sub order no") || joined.includes("supplier sku") || joined.includes("live order status")) {
    return "Meesho";
  }
  if (joined.includes("order item id") || joined.includes("bank settlement value") || joined.includes("fsn")) {
    return "Flipkart / Shopsy";
  }
  if (joined.includes("amazon") || joined.includes("asin") || joined.includes("seller sku")) {
    return "Amazon India";
  }
  if (joined.includes("channel order id") || joined.includes("remittance") || joined.includes("awb")) {
    return "Shiprocket / D2C";
  }
  return "Universal Marketplace";
}

function findHeaderRowIndex(matrix) {
  const knownTerms = ["order", "sku", "status", "settlement", "payout", "amount", "fsn", "asin"];
  let bestIdx = 0;
  let bestScore = -1;

  const scanLimit = Math.min(matrix.length, 12);
  for (let i = 0; i < scanLimit; i++) {
    const row = matrix[i] || [];
    const cleaned = row.map(cleanHeader);
    let score = 0;
    for (const cell of cleaned) {
      if (!cell) continue;
      if (knownTerms.some((t) => cell.includes(t))) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function mapColumns(cleanedHeaders) {
  const mapping = {};
  for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
    let foundIdx = -1;
    // Pass 1: exact match
    for (const alias of aliases) {
      const idx = cleanedHeaders.findIndex((h) => h === alias);
      if (idx !== -1) {
        foundIdx = idx;
        break;
      }
    }
    // Pass 2: partial match
    if (foundIdx === -1) {
      for (const alias of aliases) {
        const idx = cleanedHeaders.findIndex((h) => h.includes(alias));
        if (idx !== -1) {
          foundIdx = idx;
          break;
        }
      }
    }
    mapping[field] = foundIdx;
  }
  return mapping;
}

function normalizeStatus(rawStatus, settlement, returnCharge) {
  const s = String(rawStatus || "").toLowerCase();
  if (s.includes("rto") || s.includes("undelivered") || s.includes("courier return")) {
    return "RTO";
  }
  if (s.includes("return") || s.includes("refund") || s.includes("dto") || s.includes("reverse")) {
    return "RETURN";
  }
  if (s.includes("cancel")) {
    return "CANCELLED";
  }
  if (s.includes("deliver") || s.includes("shipped") || s.includes("completed") || s.includes("paid")) {
    return "DELIVERED";
  }
  if (settlement < 0 || returnCharge < 0) return "RETURN";
  return "DELIVERED";
}

export async function parseSettlementFile(file) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });

  // Pick the sheet with the most rows (handles multi-tab Meesho/Flipkart Excel workbooks)
  let bestSheetName = workbook.SheetNames[0];
  let maxRows = 0;
  for (const name of workbook.SheetNames) {
    const ref = workbook.Sheets[name]?.["!ref"];
    if (!ref) continue;
    const range = XLSX.utils.decode_range(ref);
    const count = range.e.r - range.s.r + 1;
    if (count > maxRows) {
      maxRows = count;
      bestSheetName = name;
    }
  }

  const sheet = workbook.Sheets[bestSheetName];
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
  if (!matrix || matrix.length < 2) {
    throw new Error("The uploaded file appears empty or unreadable.");
  }

  const headerRowIdx = findHeaderRowIndex(matrix);
  const rawHeaders = matrix[headerRowIdx] || [];
  const cleanedHeaders = rawHeaders.map(cleanHeader);
  const colMap = mapColumns(cleanedHeaders);

  if (colMap.sku === -1 && colMap.settlement === -1) {
    throw new Error(
      "Could not detect SKU or Settlement columns. Upload a Meesho, Flipkart, Amazon, or Shiprocket payment sheet (.xlsx / .csv)."
    );
  }

  const detectedPlatform = detectPlatformFromHeaders(cleanedHeaders);
  const orders = [];

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row || row.every((cell) => String(cell ?? "").trim() === "")) continue;

    const orderId =
      colMap.orderId !== -1 && row[colMap.orderId]
        ? String(row[colMap.orderId]).trim()
        : `ROW-${r}`;
    const sku =
      colMap.sku !== -1 && row[colMap.sku]
        ? String(row[colMap.sku]).trim().toUpperCase()
        : "UNMAPPED-SKU";

    // Skip summary/total footer rows inside Excel
    if (/^total|^grand\s*total|^summary/i.test(orderId) || /^total|^grand\s*total/i.test(sku)) {
      continue;
    }

    const qtyRaw = colMap.qty !== -1 ? parseMoney(row[colMap.qty]) : 1;
    const qty = Math.max(1, Math.round(qtyRaw || 1));
    const salePrice = colMap.salePrice !== -1 ? Math.abs(parseMoney(row[colMap.salePrice])) : 0;
    const settlement = colMap.settlement !== -1 ? parseMoney(row[colMap.settlement]) : 0;
    const returnCharge = colMap.returnCharge !== -1 ? parseMoney(row[colMap.returnCharge]) : 0;
    const shippingFee = colMap.shippingFee !== -1 ? parseMoney(row[colMap.shippingFee]) : 0;
    const claimAmount = colMap.claimAmount !== -1 ? parseMoney(row[colMap.claimAmount]) : 0;
    const rawStatus = colMap.status !== -1 ? String(row[colMap.status]).trim() : "";

    const status = normalizeStatus(rawStatus, settlement, returnCharge);

    orders.push({
      orderId,
      sku,
      status,
      rawStatus: rawStatus || status,
      qty,
      salePrice,
      settlement,
      returnCharge: returnCharge < 0 ? Math.abs(returnCharge) : Math.abs(returnCharge),
      shippingFee: Math.abs(shippingFee),
      claimAmount,
    });
  }

  if (orders.length === 0) {
    throw new Error("No valid order rows found in the settlement sheet.");
  }

  return {
    fileName: file.name,
    sheetName: bestSheetName,
    platform: detectedPlatform,
    orders,
  };
}

export function analyzeSettlementData(parsedData, skuCosts = {}, packingCostPerOrder = 12) {
  const { orders, platform, fileName } = parsedData;
  const skuMap = new Map();
  const claims = [];

  let totalOrders = 0;
  let deliveredOrders = 0;
  let rtoOrders = 0;
  let customerReturns = 0;
  let cancelledOrders = 0;

  let grossBankSettlement = 0;
  let totalReturnPenalty = 0;
  let totalCogs = 0;
  let totalPackingCost = 0;
  let totalClaimableAmount = 0;

  for (const ord of orders) {
    if (ord.status === "CANCELLED") {
      cancelledOrders++;
      continue;
    }

    totalOrders++;
    const unitCost = Math.max(0, Number(skuCosts[ord.sku]) || 0);
    const packCost = Math.max(0, Number(packingCostPerOrder) || 0);

    if (!skuMap.has(ord.sku)) {
      skuMap.set(ord.sku, {
        sku: ord.sku,
        totalOrders: 0,
        delivered: 0,
        deliveredUnits: 0,
        rto: 0,
        returns: 0,
        grossSales: 0,
        bankSettlement: 0,
        returnPenalty: 0,
        cogs: 0,
        packing: 0,
        netProfit: 0,
        returnRate: 0,
        verdict: "HEALTHY",
      });
    }

    const bucket = skuMap.get(ord.sku);
    bucket.totalOrders++;
    bucket.bankSettlement += ord.settlement;
    bucket.packing += packCost;
    grossBankSettlement += ord.settlement;
    totalPackingCost += packCost;

    // Return / deduction bleed
    const deductionHit =
      ord.status === "RETURN" || ord.status === "RTO"
        ? Math.max(ord.returnCharge, ord.settlement < 0 ? Math.abs(ord.settlement) : 0)
        : 0;

    if (ord.status === "DELIVERED") {
      deliveredOrders++;
      bucket.delivered++;
      bucket.deliveredUnits += ord.qty;
      bucket.grossSales += ord.salePrice || Math.max(0, ord.settlement);

      const orderCogs = unitCost * ord.qty;
      bucket.cogs += orderCogs;
      totalCogs += orderCogs;

      // Claim Check 1: Delivered order with ₹0 or negative bank settlement
      if (ord.settlement <= 0) {
        const estRecovery = ord.salePrice > 0 ? Math.round(ord.salePrice * 0.85) : Math.max(250, unitCost);
        totalClaimableAmount += estRecovery;
        claims.push({
          orderId: ord.orderId,
          sku: ord.sku,
          issueType: "ZERO PAYOUT ON DELIVERED",
          detail: `Order marked Delivered but bank payout is ₹${Math.round(ord.settlement)}.`,
          claimable: estRecovery,
          severity: "CRITICAL",
        });
      }
    } else if (ord.status === "RTO") {
      rtoOrders++;
      bucket.rto++;
      bucket.returnPenalty += deductionHit;
      totalReturnPenalty += deductionHit;

      // Claim Check 2: Heavy RTO charge dispute
      if (deductionHit >= 180) {
        const excess = Math.round(deductionHit - 90);
        totalClaimableAmount += excess;
        claims.push({
          orderId: ord.orderId,
          sku: ord.sku,
          issueType: "EXCESS RTO / WEIGHT CHARGE",
          detail: `₹${Math.round(deductionHit)} deducted on RTO shipment (expected <₹90).`,
          claimable: excess,
          severity: "HIGH",
        });
      }
    } else if (ord.status === "RETURN") {
      customerReturns++;
      bucket.returns++;
      bucket.returnPenalty += deductionHit;
      totalReturnPenalty += deductionHit;

      // Claim Check 3: Abnormal reverse shipping / weight overcharge (> ₹210)
      if (deductionHit >= 210) {
        const excess = Math.round(deductionHit - 140);
        totalClaimableAmount += excess;
        claims.push({
          orderId: ord.orderId,
          sku: ord.sku,
          issueType: "WEIGHT OVERCHARGE DISPUTE",
          detail: `Reverse shipping fee ₹${Math.round(deductionHit)} exceeds normal slab.`,
          claimable: excess,
          severity: "HIGH",
        });
      }
    }
  }

  const skuRows = Array.from(skuMap.values()).map((row) => {
    const netProfit = Math.round(row.bankSettlement - row.cogs - row.packing);
    const totalBad = row.rto + row.returns;
    const returnRate = row.totalOrders > 0 ? Math.round((totalBad / row.totalOrders) * 100) : 0;
    const marginPct = row.grossSales > 0 ? Math.round((netProfit / row.grossSales) * 100) : 0;

    let verdict = "SCALE";
    if (netProfit < 0 || returnRate >= 35) verdict = "STOP / LOSS";
    else if (returnRate >= 20 || marginPct < 12) verdict = "WATCH";

    return {
      ...row,
      bankSettlement: Math.round(row.bankSettlement),
      returnPenalty: Math.round(row.returnPenalty),
      cogs: Math.round(row.cogs),
      packing: Math.round(row.packing),
      netProfit,
      returnRate,
      marginPct,
      verdict,
    };
  });

  // Sort worst loss-makers first or highest revenue? Sort by netProfit ascending/descending cleanly
  skuRows.sort((a, b) => b.netProfit - a.netProfit);

  const netProfit = Math.round(grossBankSettlement - totalCogs - totalPackingCost);
  const overallReturnRate =
    totalOrders > 0 ? Math.round(((rtoOrders + customerReturns) / totalOrders) * 100) : 0;
  const lossMakerCount = skuRows.filter((s) => s.verdict === "STOP / LOSS").length;

  return {
    fileName,
    platform,
    totalOrders,
    deliveredOrders,
    rtoOrders,
    customerReturns,
    cancelledOrders,
    grossBankSettlement: Math.round(grossBankSettlement),
    totalReturnPenalty: Math.round(totalReturnPenalty),
    totalCogs: Math.round(totalCogs),
    totalPackingCost: Math.round(totalPackingCost),
    netProfit,
    overallReturnRate,
    lossMakerCount,
    totalClaimableAmount: Math.round(totalClaimableAmount),
    skuRows,
    claims,
  };
}

export function exportAccountantWorkbook(analysis, skuCosts) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: SKU P&L Summary
  const skuSheetData = analysis.skuRows.map((r) => ({
    SKU: r.sku,
    "Unit Cost (INR)": Number(skuCosts[r.sku]) || 0,
    "Dispatched Orders": r.totalOrders,
    Delivered: r.delivered,
    "RTO (Courier Return)": r.rto,
    "Customer Returns": r.returns,
    "Return Rate %": `${r.returnRate}%`,
    "Bank Settlement (INR)": r.bankSettlement,
    "Return Penalties (INR)": r.returnPenalty,
    "Product COGS (INR)": r.cogs,
    "Packing Cost (INR)": r.packing,
    "True Net Profit (INR)": r.netProfit,
    Verdict: r.verdict,
  }));
  const wsSku = XLSX.utils.json_to_sheet(skuSheetData);
  XLSX.utils.book_append_sheet(wb, wsSku, "SKU Profit & Loss");

  // Sheet 2: Claim Recovery Tickets
  const claimSheetData =
    analysis.claims.length > 0
      ? analysis.claims.map((c) => ({
          "Order ID": c.orderId,
          SKU: c.sku,
          "Dispute Category": c.issueType,
          Severity: c.severity,
          "Estimated Recovery (INR)": c.claimable,
          Notes: c.detail,
        }))
      : [{ Status: "Zero claim anomalies detected in this settlement file." }];
  const wsClaims = XLSX.utils.json_to_sheet(claimSheetData);
  XLSX.utils.book_append_sheet(wb, wsClaims, "Claim Recovery Tickets");

  const safePlat = analysis.platform.replace(/[^a-zA-Z0-9]/g, "_");
  XLSX.writeFile(wb, `SOLSTICE_PnL_Report_${safePlat}.xlsx`);
}

export function exportClaimsCsv(claims) {
  const headers = ["Order ID", "SKU", "Issue Type", "Severity", "Estimated Recovery (INR)", "Detail"];
  const rows = claims.map((c) => [
    `"${c.orderId}"`,
    `"${c.sku}"`,
    `"${c.issueType}"`,
    `"${c.severity}"`,
    c.claimable,
    `"${c.detail.replace(/"/g, '""')}"`,
  ]);
  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `SOLSTICE_Claim_Recovery_${claims.length}_Tickets.csv`;
  a.click();
  URL.revokeObjectURL(url);
}