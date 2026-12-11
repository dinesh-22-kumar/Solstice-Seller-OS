import { useState, useMemo, useRef, useEffect } from "react";
import {
  parseSettlementFile,
  analyzeSettlementData,
  exportAccountantWorkbook,
  exportClaimsCsv,
} from "../utils/profitEngine";
import { generateDemoSettlementFile, DEMO_DEFAULT_COSTS } from "../utils/sampleSettlement";
import ProPaywallModal from "./ProPaywallModal";

const STORAGE_COSTS_KEY = "solstice_sku_costs_v1";
const STORAGE_PACK_KEY = "solstice_pack_cost_v1";

function formatINR(num) {
  const n = Math.round(Number(num) || 0);
  const abs = Math.abs(n).toLocaleString("en-IN");
  return n < 0 ? `-₹${abs}` : `₹${abs}`;
}

export default function ProfitDesk({ proUnlocked, onProChange }) {
  const [paywallFeature, setPaywallFeature] = useState(null);
  const [parsed, setParsed] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [subTab, setSubTab] = useState("matrix");
  const [copiedClaims, setCopiedClaims] = useState(false);

  const [skuSearch, setSkuSearch] = useState("");
  const [verdictFilter, setVerdictFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("profit_desc"); // 'profit_desc' | 'loss_first' | 'return_desc'

  const [skuCosts, setSkuCosts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_COSTS_KEY) || "{}");
    } catch {
      return {};
    }
  });

  const [packingCost, setPackingCost] = useState(() => {
    const saved = localStorage.getItem(STORAGE_PACK_KEY);
    return saved !== null ? Number(saved) : 12;
  });

  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_COSTS_KEY, JSON.stringify(skuCosts));
    } catch {}
  }, [skuCosts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PACK_KEY, String(packingCost));
    } catch {}
  }, [packingCost]);

  const analysis = useMemo(() => {
    if (!parsed) return null;
    return analyzeSettlementData(parsed, skuCosts, packingCost);
  }, [parsed, skuCosts, packingCost]);

  const filteredSkus = useMemo(() => {
    if (!analysis) return [];
    let rows = [...analysis.skuRows];

    if (verdictFilter !== "ALL") {
      rows = rows.filter((r) => r.verdict === verdictFilter);
    }

    const q = skuSearch.trim().toLowerCase();
    if (q) {
      rows = rows.filter((r) => r.sku.toLowerCase().includes(q));
    }

    if (sortBy === "loss_first") {
      rows.sort((a, b) => a.netProfit - b.netProfit);
    } else if (sortBy === "return_desc") {
      rows.sort((a, b) => b.returnRate - a.returnRate);
    } else {
      rows.sort((a, b) => b.netProfit - a.netProfit);
    }
    return rows;
  }, [analysis, verdictFilter, skuSearch, sortBy]);

  const handleFile = async (file, seedDemoCosts = false) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith(".pdf")) {
      setError("That looks like a PDF shipping label! Switch to '01 // Label Slicer' for PDFs, or upload a .xlsx / .csv settlement sheet here.");
      return;
    }
    if (!/\.(xlsx|xls|csv)$/i.test(lowerName)) {
      setError("Unsupported file format. Please upload a .xlsx, .xls, or .csv marketplace payment sheet.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const data = await parseSettlementFile(file);
      if (seedDemoCosts) {
        setSkuCosts((prev) => ({ ...DEMO_DEFAULT_COSTS, ...prev }));
      }
      setParsed(data);
      setSubTab("matrix");
      setVerdictFilter("ALL");
      setSkuSearch("");
    } catch (err) {
      setError(err.message || "Could not parse settlement file.");
    } finally {
      setLoading(false);
    }
  };

  const handleRunDemoSheet = async () => {
    const demoFile = generateDemoSettlementFile();
    await handleFile(demoFile, true);
  };

  const updateSkuCost = (sku, rawVal) => {
    const val = rawVal === "" ? "" : Math.max(0, Number(rawVal) || 0);
    setSkuCosts((prev) => ({ ...prev, [sku]: val }));
  };

  const handleCopyClaimIds = async () => {
    if (!analysis?.claims?.length) return;
    const text = analysis.claims.map((c) => `${c.orderId} (${c.issueType})`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedClaims(true);
      setTimeout(() => setCopiedClaims(false), 1800);
    } catch {}
  };

  const handleExportWorkbook = () => {
    if (!proUnlocked) {
      setPaywallFeature("CA Excel Workbook (.xlsx)");
      return;
    }
    exportAccountantWorkbook(analysis, skuCosts);
  };

  const handleExportClaimsCsv = () => {
    if (!proUnlocked) {
      setPaywallFeature("Claim Recovery CSV");
      return;
    }
    exportClaimsCsv(analysis.claims);
  };

  const unpricedSkus = analysis
    ? analysis.skuRows.filter((r) => !(Number(skuCosts[r.sku]) > 0)).length
    : 0;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        hidden
        onChange={(e) => handleFile(e.target.files?.[0], false)}
      />

      {!analysis ? (
        <section className="hero-workbench">
          <div>
            <div className="eyebrow-row">
              <span>SETTLEMENT AUDIT &mdash; MEESHO / FLIPKART / AMAZON / SHIPROCKET</span>
            </div>

            <h1 className="hero-giant">
              Expose hidden <span className="highlight">RTO loss</span><br />
              in 1 upload.
            </h1>

            <p className="hero-lead">
              Bank deposits lie when reverse shipping penalties quietly eat your margin. Drop your monthly marketplace payment sheet (.xlsx or .csv) to see exact SKU net profit, red loss-makers, and missing payout claims.
            </p>

            <div className="hero-cta-row">
              <button
                type="button"
                className="tactile-btn primary"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
              >
                {loading ? "Crunching Ledger..." : "Upload Payment Sheet (.xlsx / .csv)"}
              </button>

              <button
                type="button"
                className="tactile-btn secondary"
                onClick={handleRunDemoSheet}
                disabled={loading}
              >
                ▶ Load 150-Order Demo Ledger
              </button>
            </div>

            {error && <div className="err-strip">{error}</div>}
          </div>

          <div
            className={`slicer-stage ${dragging ? "dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFile(e.dataTransfer.files?.[0], false);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
          >
            <div className="stage-top-meta">
              <span>PROFIT &amp; CLAIM X-RAY // CLIENT-SIDE SHEETJS</span>
              <span style={{ color: "var(--solar)" }}>
                {dragging ? "RELEASE LEDGER HERE" : "DROP .XLSX OR .CSV"}
              </span>
            </div>

            <div className="xray-preview-box">
              <div className="xray-row good">
                <div>
                  <strong>KURTI-BLK-M</strong>
                  <span>14% Return &bull; 36 Delivered</span>
                </div>
                <div className="xray-right">
                  <strong>+₹5,436</strong>
                  <em>SCALE</em>
                </div>
              </div>

              <div className="xray-row bad">
                <div>
                  <strong>JEANS-BLU-L</strong>
                  <span>46% Return &bull; ₹1,676 RTO Bleed</span>
                </div>
                <div className="xray-right">
                  <strong>-₹1,116</strong>
                  <em>STOP / LOSS</em>
                </div>
              </div>

              <div className="xray-row claim">
                <div>
                  <strong>CLAIM RECOVERY DETECTED</strong>
                  <span>3 Zero-Payout Delivered + 3 Weight Overcharges</span>
                </div>
                <div className="xray-right">
                  <strong>₹1,840</strong>
                  <em>RECOVERABLE</em>
                </div>
              </div>
            </div>

            <div className="drop-footer-cue">
              <div>
                <strong>Drop Monthly Settlement Workbook</strong>
                <div style={{ fontSize: "0.78rem", color: "var(--ink-soft)", marginTop: 2 }}>
                  Auto-detects column headers across Meesho, Flipkart, Amazon &amp; Shiprocket
                </div>
              </div>
              <span>ZERO CLOUD STORAGE</span>
            </div>
          </div>
        </section>
      ) : (
        <section className="results-flow">
          <div className="manifest-ticket">
            <div className="ticket-top">
              <div>
                <div className="ribbon-label" style={{ marginBottom: 4, color: "var(--solar)" }}>
                  LEDGER AUDITED // {analysis.platform.toUpperCase()} &bull; {analysis.fileName}
                </div>
                <h2 className="ticket-title">
                  True Net Profit:{" "}
                  <span style={{ color: analysis.netProfit >= 0 ? "var(--mint)" : "var(--solar)" }}>
                    {formatINR(analysis.netProfit)}
                  </span>
                </h2>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.76rem", color: "var(--ink-soft)" }}>
                  {analysis.deliveredOrders} Delivered &bull; {analysis.rtoOrders} RTO &bull; {analysis.customerReturns} Customer Returns ({analysis.overallReturnRate}% return rate)
                </div>
              </div>

              <div className="ticket-actions">
                <button
                  type="button"
                  className="tactile-btn secondary"
                  onClick={() => setParsed(null)}
                >
                  + New Sheet
                </button>
                <button
                  type="button"
                  className="tactile-btn primary"
                  onClick={handleExportWorkbook}
                >
                  {proUnlocked ? "↓ Export CA Excel (.xlsx)" : "🔒 Export CA Excel (.xlsx)"}
                </button>
              </div>
            </div>

            <div className="ticket-stats">
              <div className="stat-block">
                <span>Bank Settlement</span>
                <strong>{formatINR(analysis.grossBankSettlement)}</strong>
                <small>{analysis.totalOrders} dispatched orders</small>
              </div>
              <div className="stat-block">
                <span>Product + Packing Cost</span>
                <strong>{formatINR(analysis.totalCogs + analysis.totalPackingCost)}</strong>
                <small>COGS {formatINR(analysis.totalCogs)} + Pack {formatINR(analysis.totalPackingCost)}</small>
              </div>
              <div className="stat-block">
                <span>Return Fee Bleed</span>
                <strong style={{ color: "var(--solar-deep)" }}>
                  -{formatINR(analysis.totalReturnPenalty).replace("-", "")}
                </strong>
                <small style={{ color: "var(--solar-deep)" }}>
                  {analysis.lossMakerCount} loss-making SKU(s)
                </small>
              </div>
              <div className="stat-block">
                <span>Claimable Recovery</span>
                <strong style={{ color: "var(--mint)" }}>
                  {formatINR(analysis.totalClaimableAmount)}
                </strong>
                <small>{analysis.claims.length} ticket(s) flagged</small>
              </div>
            </div>
          </div>

          <div className="profit-toolbar">
            <div className="subtab-group">
              <button
                type="button"
                className={`subtab-btn ${subTab === "matrix" ? "active" : ""}`}
                onClick={() => setSubTab("matrix")}
              >
                SKU Profit Matrix ({analysis.skuRows.length})
              </button>
              <button
                type="button"
                className={`subtab-btn ${subTab === "claims" ? "active" : ""}`}
                onClick={() => setSubTab("claims")}
              >
                Claim Recovery Tickets ({analysis.claims.length})
              </button>
            </div>

            <div className="pack-cost-control">
              <label htmlFor="pack-cost-input">PACKING COST / ORDER (₹)</label>
              <input
                id="pack-cost-input"
                type="number"
                min="0"
                step="1"
                value={packingCost}
                onChange={(e) => setPackingCost(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </div>

          {unpricedSkus > 0 && subTab === "matrix" && (
            <div className="info-nudge">
              Enter your unit buying cost (₹) in the <strong>Buying Cost</strong> column below for {unpricedSkus} SKU(s) to calculate exact net margin. Costs auto-save in your browser.
            </div>
          )}

          {subTab === "matrix" ? (
            <div className="desk-card">
              <div className="card-head">
                <h3>SKU-Wise True Net Profit &amp; RTO Kill Switch</h3>
                <span>Edit Buying Cost to recalculate live</span>
              </div>

              {/* INTERACTIVE FILTER & SEARCH BAR */}
              <div className="interactive-filter-bar">
                <input
                  type="text"
                  className="desk-search-input"
                  placeholder="Search SKU code..."
                  value={skuSearch}
                  onChange={(e) => setSkuSearch(e.target.value)}
                />

                <div className="filter-pill-group">
                  {["ALL", "STOP / LOSS", "WATCH", "SCALE"].map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`filter-pill ${verdictFilter === v ? "active" : ""} ${
                        v === "STOP / LOSS" ? "danger" : ""
                      }`}
                      onClick={() => setVerdictFilter(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>

                <select
                  className="desk-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort SKUs"
                >
                  <option value="profit_desc">Sort: Highest Profit</option>
                  <option value="loss_first">Sort: Worst Loss First</option>
                  <option value="return_desc">Sort: Highest Return %</option>
                </select>
              </div>

              <div className="table-scroll">
                <table className="profit-table">
                  <thead>
                    <tr>
                      <th>SKU CODE</th>
                      <th>BUYING COST (₹)</th>
                      <th>ORDERS (DEL / RTO / RET)</th>
                      <th>RETURN %</th>
                      <th>BANK PAYOUT</th>
                      <th>RETURN BLEED</th>
                      <th>NET PROFIT</th>
                      <th>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSkus.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: "center", padding: "24px", color: "var(--ink-soft)" }}>
                          No SKUs match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredSkus.map((row) => {
                        const costVal = skuCosts[row.sku] ?? "";
                        const isLoss = row.verdict === "STOP / LOSS";
                        const isWatch = row.verdict === "WATCH";
                        return (
                          <tr key={row.sku} className={isLoss ? "row-loss" : ""}>
                            <td className="mono-bold">{row.sku}</td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                className="cost-inline-input"
                                placeholder="₹0"
                                value={costVal}
                                onChange={(e) => updateSkuCost(row.sku, e.target.value)}
                              />
                            </td>
                            <td className="mono-cell">
                              <strong>{row.totalOrders}</strong>{" "}
                              <span className="muted-split">
                                ({row.delivered} / {row.rto} / {row.returns})
                              </span>
                            </td>
                            <td>
                              <span
                                className={`rate-pill ${
                                  row.returnRate >= 35 ? "high" : row.returnRate >= 20 ? "med" : "low"
                                }`}
                              >
                                {row.returnRate}%
                              </span>
                            </td>
                            <td className="mono-cell">{formatINR(row.bankSettlement)}</td>
                            <td className="mono-cell" style={{ color: "var(--solar-deep)" }}>
                              {row.returnPenalty > 0 ? `-${formatINR(row.returnPenalty)}` : "₹0"}
                            </td>
                            <td
                              className="mono-bold"
                              style={{ color: row.netProfit >= 0 ? "var(--mint)" : "var(--solar-deep)" }}
                            >
                              {formatINR(row.netProfit)}
                            </td>
                            <td>
                              <span
                                className={`verdict-stamp ${
                                  isLoss ? "loss" : isWatch ? "watch" : "scale"
                                }`}
                              >
                                {row.verdict}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="desk-card">
              <div className="card-head">
                <h3>Flagged Claim Recovery Orders ({analysis.claims.length})</h3>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="mini-desk-btn"
                    onClick={handleCopyClaimIds}
                    disabled={analysis.claims.length === 0}
                  >
                    {copiedClaims ? "✓ Copied IDs" : "Copy Order IDs"}
                  </button>
                  <button
                    type="button"
                    className="mini-desk-btn primary"
                    onClick={handleExportClaimsCsv}
                    disabled={analysis.claims.length === 0}
                  >
                    {proUnlocked ? "↓ Download Claims CSV" : "🔒 Download Claims CSV"}
                  </button>
                </div>
              </div>

              {analysis.claims.length === 0 ? (
                <div className="clean-claims-msg">
                  No zero-payout delivered orders or abnormal weight deductions detected in this settlement file.
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="profit-table">
                    <thead>
                      <tr>
                        <th>ORDER ID</th>
                        <th>SKU</th>
                        <th>DISPUTE TYPE</th>
                        <th>DETAILS</th>
                        <th>EST. RECOVERY</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.claims.map((c, idx) => (
                        <tr key={`${c.orderId}-${idx}`}>
                          <td className="mono-bold">{c.orderId}</td>
                          <td className="mono-cell">{c.sku}</td>
                          <td>
                            <span className={`verdict-stamp ${c.severity === "CRITICAL" ? "loss" : "watch"}`}>
                              {c.issueType}
                            </span>
                          </td>
                          <td style={{ fontSize: "0.8rem", color: "var(--ink-soft)" }}>{c.detail}</td>
                          <td className="mono-bold" style={{ color: "var(--mint)" }}>
                            +{formatINR(c.claimable)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <ProPaywallModal
        open={Boolean(paywallFeature)}
        featureName={paywallFeature}
        onClose={() => setPaywallFeature(null)}
        onUnlocked={(lic) => onProChange?.(Boolean(lic))}
      />
    </>
  );
}