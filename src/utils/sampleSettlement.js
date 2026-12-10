import * as XLSX from "xlsx";

export const DEMO_DEFAULT_COSTS = {
  "KURTI-BLK-M": 215,
  "CASE-IP15-CLR": 78,
  "TEE-OVS-XL": 305,
  "JEANS-BLU-L": 430,
  "DRESS-RED-S": 465,
};

const SKU_CATALOG = [
  { sku: "KURTI-BLK-M", sell: 449, payout: 392, retFee: 145, count: 42, deliv: 36, rto: 3, ret: 3 },
  { sku: "CASE-IP15-CLR", sell: 249, payout: 204, retFee: 118, count: 34, deliv: 31, rto: 2, ret: 1 },
  { sku: "TEE-OVS-XL", sell: 549, payout: 468, retFee: 152, count: 28, deliv: 21, rto: 3, ret: 4 },
  { sku: "JEANS-BLU-L", sell: 699, payout: 575, retFee: 168, count: 26, deliv: 14, rto: 4, ret: 8 },
  { sku: "DRESS-RED-S", sell: 799, payout: 640, retFee: 174, count: 20, deliv: 10, rto: 3, ret: 7 },
];

export function generateDemoSettlementFile() {
  const rows = [];
  let seq = 51001;

  SKU_CATALOG.forEach((item) => {
    // 1. Delivered orders
    for (let i = 0; i < item.deliv; i++) {
      // Plant 3 realistic missing-payout anomalies across the dataset
      const isMissingPayout =
        (item.sku === "KURTI-BLK-M" && i === 4) ||
        (item.sku === "TEE-OVS-XL" && i === 2) ||
        (item.sku === "JEANS-BLU-L" && i === 1);

      rows.push({
        "Sub Order No": `MSH-2026-${seq++}`,
        "Supplier SKU": item.sku,
        "Live Order Status": "Delivered",
        Quantity: 1,
        "Final Selling Price": item.sell,
        "Final Settlement Amount": isMissingPayout ? 0 : item.payout,
        "Return Shipping Charge": 0,
        Compensation: 0,
      });
    }

    // 2. RTO (Courier Return) orders
    for (let i = 0; i < item.rto; i++) {
      const isHeavyRto = item.sku === "JEANS-BLU-L" && i === 0;
      const rtoHit = isHeavyRto ? 215 : 0;
      rows.push({
        "Sub Order No": `MSH-2026-${seq++}`,
        "Supplier SKU": item.sku,
        "Live Order Status": "RTO",
        Quantity: 1,
        "Final Selling Price": item.sell,
        "Final Settlement Amount": -rtoHit,
        "Return Shipping Charge": rtoHit,
        Compensation: 0,
      });
    }

    // 3. Customer Return orders (reverse shipping deduction)
    for (let i = 0; i < item.ret; i++) {
      const isWeightOvercharge =
        (item.sku === "JEANS-BLU-L" && i === 0) ||
        (item.sku === "DRESS-RED-S" && i === 1);
      const fee = isWeightOvercharge ? 285 : item.retFee;

      rows.push({
        "Sub Order No": `MSH-2026-${seq++}`,
        "Supplier SKU": item.sku,
        "Live Order Status": "Customer Return",
        Quantity: 1,
        "Final Selling Price": item.sell,
        "Final Settlement Amount": -fee,
        "Return Shipping Charge": fee,
        Compensation: 0,
      });
    }
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Order Payments");
  const outBytes = XLSX.write(wb, { bookType: "xlsx", type: "array" });

  return new File([outBytes], "demo_meesho_150_orders_settlement.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}