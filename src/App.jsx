import { useState, useRef } from "react";
import "./App.css";
import { PLATFORMS } from "./platforms/adapters";
import { processShippingLabels } from "./utils/pdfEngine";
import { generateSampleLabelPdf } from "./utils/sampleGenerator";
import { isProUnlocked } from "./utils/licenseGate";
import ProfitDesk from "./components/ProfitDesk";
import ProPaywallModal from "./components/ProPaywallModal";

function SolsticeSunMark({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="60" height="60" rx="14" fill="#141417" />
      <circle cx="32" cy="30" r="13" fill="#FF4D1C" />
      <line x1="10" y1="42" x2="54" y2="42" stroke="#FFFDF8" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="18" y1="50" x2="46" y2="50" stroke="#2DD4BF" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export default function App() {
  const [activeModule, setActiveModule] = useState("dispatch");
  const [platform, setPlatform] = useState("auto");
  const [layoutMode, setLayoutMode] = useState("thermal");
  const [sortMode, setSortMode] = useState("courier_sku");
  const [includePickList, setIncludePickList] = useState(true);

  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [packedSkus, setPackedSkus] = useState({});
  const [zoomImg, setZoomImg] = useState(null);

  const [proUnlocked, setProUnlocked] = useState(() => isProUnlocked());
  const [licenseModalOpen, setLicenseModalOpen] = useState(false);

  const fileInputRef = useRef(null);

  const addPdfFiles = (incomingList) => {
    const pdfs = Array.from(incomingList || []).filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );
    if (!pdfs.length) {
      setError("Drop valid .pdf shipping label exports from Meesho, Flipkart, Amazon, or Shiprocket.");
      return;
    }
    setError("");
    setFiles((prev) => [...prev, ...pdfs]);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    addPdfFiles(e.dataTransfer.files);
  };

  const runProcessor = async (overrideFiles, overrideOpts = {}) => {
    const list = overrideFiles || files;
    if (!list.length) {
      setError("Add a shipping label PDF first, or click 'Run 12-Order Live Demo'.");
      return;
    }
    setError("");
    setProcessing(true);
    setStatusMsg("Slicing invoices & sorting SKUs...");
    try {
      if (result?.downloadUrl) URL.revokeObjectURL(result.downloadUrl);
      const output = await processShippingLabels(
        list,
        {
          platform: overrideOpts.platform ?? platform,
          layoutMode: overrideOpts.layoutMode ?? layoutMode,
          sortMode: overrideOpts.sortMode ?? sortMode,
          includePickList: overrideOpts.includePickList ?? includePickList,
        },
        (msg) => setStatusMsg(msg)
      );
      setPackedSkus({});
      setResult(output);
    } catch (err) {
      setError(err.message || "Could not process shipping label PDF.");
    } finally {
      setProcessing(false);
      setStatusMsg("");
    }
  };

  const handleRunDemo = async () => {
    setError("");
    setProcessing(true);
    setStatusMsg("Generating messy 12-order A4 export...");
    try {
      const sampleFile = await generateSampleLabelPdf(platform);
      const next = [sampleFile];
      setFiles(next);
      await runProcessor(next);
    } catch (err) {
      setProcessing(false);
      setError(err.message || "Could not generate sample PDF.");
    }
  };

  const togglePacked = (key) => {
    setPackedSkus((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetDesk = () => {
    if (result?.downloadUrl) URL.revokeObjectURL(result.downloadUrl);
    setResult(null);
    setFiles([]);
    setPackedSkus({});
    setError("");
  };

  const packedCount = result
    ? result.skuSummary.filter((r) => packedSkus[`${r.sku}-${r.size}`]).length
    : 0;

  return (
    <div className="desk-wrap">
      {/* FULLSCREEN LABEL ZOOM LIGHTBOX */}
      {zoomImg && (
        <div className="zoom-backdrop" onClick={() => setZoomImg(null)}>
          <img src={zoomImg} alt="Cropped thermal label fullscreen preview" />
        </div>
      )}

      {/* PRO LICENSE KEY MODAL */}
      <ProPaywallModal
        open={licenseModalOpen}
        featureName="CA Exports & Claim CSVs"
        onClose={() => setLicenseModalOpen(false)}
        onUnlocked={(lic) => setProUnlocked(Boolean(lic))}
      />

      {/* EDITORIAL MASTHEAD */}
      <header className="masthead">
        <div className="brand-mark">
          <SolsticeSunMark size={36} />
          <span className="brand-word">SOLSTICE</span>
          <span className="brand-tag">DISPATCH DESK v1.0</span>
        </div>

        <nav className="mode-switch" aria-label="Workspace modules">
          <button
            type="button"
            className={`mode-btn ${activeModule === "dispatch" ? "active" : ""}`}
            onClick={() => setActiveModule("dispatch")}
          >
            01 // Label Slicer
          </button>
          <button
            type="button"
            className={`mode-btn ${activeModule === "profit" ? "active" : ""}`}
            onClick={() => setActiveModule("profit")}
          >
            02 // Profit &amp; RTO
          </button>
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="privacy-stamp" title="All PDF & Excel processing stays strictly on your device">
            <span>OFFLINE ENGINE</span>
            <span className="stamp-sep" />
            <span className="stamp-muted">0% UPLOAD</span>
          </div>

          <button
            type="button"
            className="privacy-stamp"
            style={{
              cursor: "pointer",
              background: proUnlocked ? "var(--ink)" : "var(--paper)",
              color: proUnlocked ? "var(--paper)" : "var(--solar-deep)",
            }}
            onClick={() => setLicenseModalOpen(true)}
            title="Manage SOLSTICE Pro License Key"
          >
            <span>{proUnlocked ? "PRO ACTIVE" : "FREE // UPGRADE"}</span>
          </button>
        </div>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => addPdfFiles(e.target.files)}
      />

      {activeModule === "dispatch" ? (
        !result ? (
          /* ==========================================
             FULL-WIDTH KINETIC HERO WORKBENCH
          ========================================== */
          <section className="hero-workbench">
            <div>
              <div className="eyebrow-row">
                <span>THERMAL DISPATCH &mdash; 4 MARKETPLACES</span>
              </div>

              <h1 className="hero-giant">
                Drop raw A4.<br />
                Pull <span className="highlight">crisp 4&times;6</span><br />
                in 2 seconds.
              </h1>

              <p className="hero-lead">
                Stop cutting A4 labels with scissors or packing wrong sizes. SOLSTICE detects your marketplace, laser-slices Tax Invoices dynamically, groups identical SKUs, and prints a Page 0 warehouse Pick-List—100% inside your browser.
              </p>

              <div className="ribbon-label">1. Choose Marketplace (Or Keep Auto-Detect)</div>
              <div className="platform-ribbon">
                {Object.values(PLATFORMS).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`plat-chip ${platform === p.id ? "selected" : ""}`}
                    onClick={() => setPlatform(p.id)}
                    disabled={processing}
                  >
                    <span>{p.name}</span>
                    <small>{p.tag}</small>
                  </button>
                ))}
              </div>

              <div className="hero-cta-row">
                <button
                  type="button"
                  className="tactile-btn primary"
                  onClick={() => (files.length ? runProcessor() : fileInputRef.current?.click())}
                  disabled={processing}
                >
                  {processing
                    ? statusMsg || "Slicing Labels..."
                    : files.length
                    ? `Compile ${files.length} PDF File(s) →`
                    : "Upload Raw Label PDFs"}
                </button>

                <button
                  type="button"
                  className="tactile-btn secondary"
                  onClick={handleRunDemo}
                  disabled={processing}
                >
                  ▶ Run 12-Order Live Demo
                </button>
              </div>

              {files.length > 0 && (
                <div className="queued-strip">
                  {files.map((f, idx) => (
                    <span key={`${f.name}-${idx}`} className="queued-pill">
                      {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        title="Remove file"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {error && <div className="err-strip">{error}</div>}
            </div>

            {/* RIGHT SIDE: ANIMATED LASER-SLICER DROP BAY */}
            <div
              className={`slicer-stage ${dragging ? "dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
            >
              <div className="stage-top-meta">
                <span>LIVE CUTTER PREVIEW // ANCHOR-TEXT ENGINE</span>
                <span style={{ color: "var(--solar)" }}>
                  {dragging ? "RELEASE TO SLICE" : "DROP PDF ANYWHERE HERE"}
                </span>
              </div>

              <div className="live-slicer-rig">
                {/* Raw A4 Sheet Being Sliced Live */}
                <div className="mock-a4">
                  <div className="mock-label-top">
                    <div className="mock-hdr">
                      <span>{PLATFORMS[platform]?.name.toUpperCase()}</span>
                      <span>COD</span>
                    </div>
                    <div className="mock-barcode" />
                    <div className="mock-sku-pill">
                      <span>SKU: KURTI-BLK-M</span>
                      <span>QTY 2</span>
                    </div>
                  </div>

                  <div className="laser-cut-beam">
                    <span>AUTO-CUT</span>
                  </div>

                  <div className="mock-invoice-waste">
                    <strong>TAX INVOICE (SLICED OFF)</strong>
                    <div>Empty A4 margin &amp; billing copy removed automatically</div>
                  </div>
                </div>

                {/* Output Sorted Thermal Stickers */}
                <div className="mock-thermal-stack">
                  <div className="thermal-card">
                    <strong>PAGE 0 // PICK-LIST</strong>
                    <span>4× KURTI-BLK-M &bull; 3× JEANS-L</span>
                  </div>
                  <div className="thermal-card" style={{ animationDelay: "-1.2s" }}>
                    <strong>4&times;6 THERMAL STACK</strong>
                    <span>Sorted: Valmo &rarr; Delhivery</span>
                  </div>
                </div>
              </div>

              <div className="drop-footer-cue">
                <div>
                  <strong>Click or Drop Multiple Label PDFs</strong>
                  <div style={{ fontSize: "0.78rem", color: "var(--ink-soft)", marginTop: 2 }}>
                    Batch merges Meesho, Flipkart, Amazon &amp; Shiprocket into one print file
                  </div>
                </div>
                <span>NO SERVER UPLOAD</span>
              </div>
            </div>
          </section>
        ) : (
          /* ==========================================
             RESULTS DESK: PERFORATED TICKET + CHECKLIST
          ========================================== */
          <section className="results-flow">
            {/* PERFORATED DISPATCH MANIFEST TICKET */}
            <div className="manifest-ticket">
              <div className="ticket-top">
                <div>
                  <div className="ribbon-label" style={{ marginBottom: 4, color: "var(--solar)" }}>
                    MANIFEST COMPILED // {result.detectedPlatforms.map((p) => p.toUpperCase()).join(" + ")} &bull; {result.elapsedMs}MS
                  </div>
                  <h2 className="ticket-title">
                    {result.totalOrders} Thermal Labels Ready to Print
                  </h2>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.76rem", color: "var(--ink-soft)" }}>
                    {result.anchorSuccessCount}/{result.totalOrders} dynamic Tax Invoice cuts matched &bull; {result.codCount} COD / {result.prepaidCount} Prepaid
                  </div>
                </div>

                <div className="ticket-actions">
                  <button type="button" className="tactile-btn secondary" onClick={resetDesk}>
                    + New Batch
                  </button>
                  <a href={result.downloadUrl} download={result.fileName} className="tactile-btn primary">
                    ↓ Download Print PDF ({result.outputPages}p)
                  </a>
                </div>
              </div>

              <div className="ticket-stats">
                <div className="stat-block">
                  <span>Orders Sliced</span>
                  <strong>{result.totalOrders}</strong>
                  <small>{result.outputPages} print pages</small>
                </div>
                <div className="stat-block">
                  <span>Unique SKUs</span>
                  <strong>{result.skuSummary.length}</strong>
                  <small>{packedCount}/{result.skuSummary.length} ticked packed</small>
                </div>
                <div className="stat-block">
                  <span>COD Share</span>
                  <strong>{Math.round((result.codCount / result.totalOrders) * 100)}%</strong>
                  <small>{result.codCount} COD &bull; {result.prepaidCount} Prepaid</small>
                </div>
                <div className="stat-block">
                  <span>Local Speed</span>
                  <strong>{result.elapsedMs}ms</strong>
                  <small>100% browser memory</small>
                </div>
              </div>
            </div>

            {/* BENTO SPLIT: INTERACTIVE PACKER CLIPBOARD + COURIERS */}
            <div className="bento-desk">
              <div className="desk-card">
                <div className="card-head">
                  <h3>Interactive Warehouse Pick-List</h3>
                  <span>Click any row to mark packed</span>
                </div>
                <div className="pick-list">
                  {result.skuSummary.map((row) => {
                    const key = `${row.sku}-${row.size}`;
                    const isPacked = Boolean(packedSkus[key]);
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`pick-row ${isPacked ? "packed" : ""}`}
                        onClick={() => togglePacked(key)}
                      >
                        <div className="pick-left">
                          <span className="check-box">{isPacked ? "✓" : ""}</span>
                          <div>
                            <div className="pick-sku">{row.sku}</div>
                            <div className="pick-meta">
                              Size: {row.size || "STD"} &bull; {row.orders} order(s)
                            </div>
                          </div>
                        </div>
                        <span className="qty-stamp">{row.totalQty} pcs</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="desk-card">
                <div className="card-head">
                  <h3>Courier Handover Bags</h3>
                  <span>Sorted cleanly</span>
                </div>
                <div className="courier-list">
                  {result.courierSummary.map((c) => {
                    const pct = Math.round((c.count / result.totalOrders) * 100);
                    return (
                      <div key={c.courier}>
                        <div className="courier-row-head">
                          <span>{c.courier}</span>
                          <span style={{ fontFamily: "var(--font-mono)", color: "var(--solar-deep)" }}>
                            {c.count} bags ({pct}%)
                          </span>
                        </div>
                        <div className="courier-track">
                          <div className="courier-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* PRINT PREVIEW CONVEYOR */}
            <div className="desk-card">
              <div className="card-head">
                <h3>Cropped Output Preview (First {result.previews.length} Pages)</h3>
                <span>Click any label to zoom fullscreen</span>
              </div>
              <div className="preview-conveyor">
                {result.previews.map((thumb) => (
                  <div
                    key={thumb.pageNumber}
                    className="label-sheet-card"
                    onClick={() => setZoomImg(thumb.dataUrl)}
                  >
                    <div className="sheet-cap">
                      <span>
                        {result.includePickList && thumb.pageNumber === 1
                          ? "PAGE 0 // PICK-LIST"
                          : `LABEL #${thumb.pageNumber}`}
                      </span>
                      <span>{result.layoutMode === "thermal" ? "4x6" : "A4 4-UP"}</span>
                    </div>
                    <img src={thumb.dataUrl} alt={`Page ${thumb.pageNumber}`} />
                  </div>
                ))}
              </div>
            </div>
          </section>
        )
      ) : (
        /* PHASE 2: PROFIT & RTO DESK */
        <ProfitDesk proUnlocked={proUnlocked} onProChange={setProUnlocked} />
      )}

      {/* FLOATING BOTTOM HARDWARE COMMAND DOCK */}
      {activeModule === "dispatch" && (
        <div className="floating-dock-wrap">
          <div className="command-dock">
            <div className="dock-group">
              <span className="dock-label">Format</span>
              <button
                type="button"
                className={`dock-pill ${layoutMode === "thermal" ? "active" : ""}`}
                onClick={() => {
                  setLayoutMode("thermal");
                  if (result && files.length) runProcessor(files, { layoutMode: "thermal" });
                }}
                disabled={processing}
              >
                4&times;6 Thermal
              </button>
              <button
                type="button"
                className={`dock-pill ${layoutMode === "a4_4up" ? "active" : ""}`}
                onClick={() => {
                  setLayoutMode("a4_4up");
                  if (result && files.length) runProcessor(files, { layoutMode: "a4_4up" });
                }}
                disabled={processing}
              >
                4-per-A4
              </button>
            </div>

            <div className="dock-group">
              <span className="dock-label">Sort</span>
              <button
                type="button"
                className={`dock-pill ${sortMode === "courier_sku" ? "active" : ""}`}
                onClick={() => {
                  setSortMode("courier_sku");
                  if (result && files.length) runProcessor(files, { sortMode: "courier_sku" });
                }}
                disabled={processing}
              >
                Courier &rarr; SKU
              </button>
              <button
                type="button"
                className={`dock-pill ${sortMode === "sku_only" ? "active" : ""}`}
                onClick={() => {
                  setSortMode("sku_only");
                  if (result && files.length) runProcessor(files, { sortMode: "sku_only" });
                }}
                disabled={processing}
              >
                SKU Bulk
              </button>
            </div>

            <div className="dock-group">
              <button
                type="button"
                className={`dock-pill ${includePickList ? "active" : ""}`}
                onClick={() => {
                  const next = !includePickList;
                  setIncludePickList(next);
                  if (result && files.length) runProcessor(files, { includePickList: next });
                }}
                disabled={processing}
              >
                {includePickList ? "✓ Pick-List On" : "Pick-List Off"}
              </button>

              <button
                type="button"
                className="dock-cta"
                onClick={() => (files.length ? runProcessor() : handleRunDemo())}
                disabled={processing}
              >
                {processing ? "Slicing..." : files.length ? "Re-Compile PDF" : "Demo 12 Labels"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}