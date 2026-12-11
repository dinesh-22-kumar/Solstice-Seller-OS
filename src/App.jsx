import { useState, useRef, useEffect } from "react";
import "./App.css";
import { PLATFORMS } from "./platforms/adapters";
import { processShippingLabels, preFlightCheckPdfs } from "./utils/pdfEngine";
import { generateSampleLabelPdf } from "./utils/sampleGenerator";
import { isProUnlocked } from "./utils/licenseGate";
import ProfitDesk from "./components/ProfitDesk";
import ProPaywallModal from "./components/ProPaywallModal";
import GuideModal from "./components/GuideModal";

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
  const [preFlight, setPreFlight] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [packedSkus, setPackedSkus] = useState({});
  const [pickSearch, setPickSearch] = useState("");
  const [zoomImg, setZoomImg] = useState(null);
  const [toast, setToast] = useState("");

  const [proUnlocked, setProUnlocked] = useState(() => isProUnlocked());
  const [licenseModalOpen, setLicenseModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const fileInputRef = useRef(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? "" : cur)), 2600);
  };

  useEffect(() => {
    if (!zoomImg) return;
    const onKey = (e) => {
      if (e.key === "Escape") setZoomImg(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomImg]);

  const runPreFlight = async (fileList, targetPlatform = platform) => {
    if (!fileList.length) {
      setPreFlight(null);
      return;
    }
    const report = await preFlightCheckPdfs(fileList, targetPlatform);
    setPreFlight(report);
    if (report.blockingError) {
      setError(report.blockingError);
    } else {
      setError("");
    }
  };

  const addPdfFiles = async (incomingList) => {
    const pdfs = Array.from(incomingList || []).filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );
    if (!pdfs.length) {
      setError("Drop valid .pdf shipping label exports from Meesho, Flipkart, Amazon, or Shiprocket.");
      return;
    }
    setError("");
    const nextFiles = [...files, ...pdfs];
    setFiles(nextFiles);
    await runPreFlight(nextFiles, platform);
  };

  const handleRemoveFile = async (idx) => {
    const nextFiles = files.filter((_, i) => i !== idx);
    setFiles(nextFiles);
    await runPreFlight(nextFiles, platform);
  };

  const handlePlatformSelect = async (nextPlat) => {
    setPlatform(nextPlat);
    if (files.length) {
      await runPreFlight(files, nextPlat);
    }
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
    if (preFlight?.blockingError && !overrideFiles) {
      setError(preFlight.blockingError);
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
      setPickSearch("");
      setResult(output);
      showToast(`Compiled ${output.totalOrders} labels in ${output.elapsedMs}ms`);
    } catch (err) {
      setError(err.message || "Could not process shipping label PDF.");
    } finally {
      setProcessing(false);
      setStatusMsg("");
    }
  };

  const handleRunDemo = async () => {
    setActiveModule("dispatch");
    setError("");
    setPreFlight(null);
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

  const handleToggleAllPacked = () => {
    if (!result) return;
    const allDone = result.skuSummary.every((r) => packedSkus[`${r.sku}-${r.size}`]);
    if (allDone) {
      setPackedSkus({});
      showToast("Pick-list reset");
    } else {
      const next = {};
      result.skuSummary.forEach((r) => {
        next[`${r.sku}-${r.size}`] = true;
      });
      setPackedSkus(next);
      showToast("All SKUs marked packed!");
    }
  };

  const resetDesk = () => {
    if (result?.downloadUrl) URL.revokeObjectURL(result.downloadUrl);
    setResult(null);
    setFiles([]);
    setPreFlight(null);
    setPackedSkus({});
    setPickSearch("");
    setError("");
  };

  const packedCount = result
    ? result.skuSummary.filter((r) => packedSkus[`${r.sku}-${r.size}`]).length
    : 0;
  const packPct = result?.skuSummary?.length
    ? Math.round((packedCount / result.skuSummary.length) * 100)
    : 0;

  const visiblePickRows = result
    ? result.skuSummary.filter((r) =>
        `${r.sku} ${r.size}`.toLowerCase().includes(pickSearch.trim().toLowerCase())
      )
    : [];

  return (
    <div className="desk-wrap">
      {/* FLOATING TOAST FEEDBACK */}
      {toast && <div className="solstice-toast">{toast}</div>}

      {/* FULLSCREEN LABEL ZOOM LIGHTBOX */}
      {zoomImg && (
        <div className="zoom-backdrop" onClick={() => setZoomImg(null)}>
          <img src={zoomImg} alt="Cropped thermal label fullscreen preview" />
        </div>
      )}

      {/* INTERACTIVE GUIDE MODAL */}
      <GuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onStartLabelDemo={handleRunDemo}
        onSwitchToProfit={() => setActiveModule("profit")}
      />

      {/* PRO LICENSE KEY MODAL */}
      <ProPaywallModal
        open={licenseModalOpen}
        featureName="CA Exports & Claim CSVs"
        onClose={() => setLicenseModalOpen(false)}
        onUnlocked={(lic) => {
          setProUnlocked(Boolean(lic));
          showToast(lic ? "SOLSTICE Pro unlocked!" : "Pro key locked");
        }}
      />

      {/* EDITORIAL MASTHEAD */}
      <header className="masthead">
        <div className="brand-mark">
          <SolsticeSunMark size={36} />
          <span className="brand-word">SOLSTICE</span>
          <span className="brand-tag">DISPATCH DESK v1.1</span>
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

        <div className="masthead-right-tools">
          <button
            type="button"
            className="guide-trigger-btn"
            onClick={() => setGuideOpen(true)}
            title="Open SOLSTICE Step-by-Step Guide"
          >
            <span className="guide-dot">?</span>
            <span>GUIDE</span>
          </button>

          <div className="privacy-stamp" title="All PDF & Excel processing stays strictly on your device">
            <span>OFFLINE</span>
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
        onChange={(e) => {
          addPdfFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {activeModule === "dispatch" ? (
        !result ? (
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
                    onClick={() => handlePlatformSelect(p.id)}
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
                  disabled={processing || Boolean(preFlight?.blockingError)}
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
                        onClick={() => handleRemoveFile(idx)}
                        title="Remove file"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* PRE-FLIGHT PDF STATUS CARD */}
              {preFlight && !preFlight.blockingError && (
                <div className={`preflight-card ${preFlight.warnings.length ? "warn" : "ok"}`}>
                  <div className="preflight-head">
                    <span>
                      {preFlight.warnings.length ? "⚠ PRE-FLIGHT CHECK" : "✓ PRE-FLIGHT PASSED"} &bull;{" "}
                      {preFlight.totalPages} PAGE(S) SCANNED
                    </span>
                    {preFlight.detectedPlatforms.length > 0 && (
                      <strong>{preFlight.detectedPlatforms.map((p) => p.toUpperCase()).join(" + ")}</strong>
                    )}
                  </div>

                  {preFlight.warnings.length === 0 ? (
                    <div className="preflight-msg">
                      Valid shipping label structure detected. Click <strong>Compile</strong> to slice cleanly.
                    </div>
                  ) : (
                    <div className="preflight-warn-list">
                      {preFlight.warnings.map((w, i) => (
                        <div key={i}>• {w}</div>
                      ))}
                      {preFlight.suggestedPlatform && (
                        <div style={{ marginTop: 8 }}>
                          <button
                            type="button"
                            className="mini-desk-btn primary"
                            onClick={() => {
                              handlePlatformSelect(preFlight.suggestedPlatform);
                              showToast(`Switched to ${PLATFORMS[preFlight.suggestedPlatform]?.name}`);
                            }}
                          >
                            Switch to {PLATFORMS[preFlight.suggestedPlatform]?.name}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {error && <div className="err-strip">{error}</div>}
            </div>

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
          <section className="results-flow">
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

            <div className="bento-desk">
              <div className="desk-card">
                <div className="card-head">
                  <h3>Interactive Warehouse Pick-List</h3>
                  <button type="button" className="mini-desk-btn" onClick={handleToggleAllPacked}>
                    {packPct === 100 ? "Reset Ticks" : "Mark All Packed"}
                  </button>
                </div>

                {/* LIVE PACKING PROGRESS BAR */}
                <div className="pack-progress-wrap">
                  <div className="pack-progress-meta">
                    <span>{packPct === 100 ? "✓ BATCH READY FOR HANDOVER" : `PACKING PROGRESS (${packedCount}/${result.skuSummary.length})`}</span>
                    <strong>{packPct}%</strong>
                  </div>
                  <div className="pack-progress-track">
                    <div className="pack-progress-fill" style={{ width: `${packPct}%` }} />
                  </div>
                </div>

                {result.skuSummary.length > 4 && (
                  <input
                    type="text"
                    className="desk-search-input"
                    style={{ width: "100%", marginBottom: 12 }}
                    placeholder="Quick find SKU or size..."
                    value={pickSearch}
                    onChange={(e) => setPickSearch(e.target.value)}
                  />
                )}

                <div className="pick-list">
                  {visiblePickRows.map((row) => {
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
        <ProfitDesk proUnlocked={proUnlocked} onProChange={setProUnlocked} />
      )}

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