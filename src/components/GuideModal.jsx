import { useState, useEffect } from "react";

export default function GuideModal({ open, onClose, onStartLabelDemo, onSwitchToProfit }) {
  const [tab, setTab] = useState("slicer"); // 'slicer' | 'profit' | 'tips'

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="guide-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="paywall-head">
          <div>
            <div className="ribbon-label" style={{ color: "var(--solar)", marginBottom: 4 }}>
              SOLSTICE FIELD MANUAL // V1.1
            </div>
            <h3 style={{ fontFamily: "var(--font-display)", margin: 0, fontSize: "1.45rem" }}>
              How to Use SOLSTICE in 60 Seconds
            </h3>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Close guide">
            &times;
          </button>
        </div>

        <div className="guide-tab-row">
          <button
            type="button"
            className={`guide-tab-btn ${tab === "slicer" ? "active" : ""}`}
            onClick={() => setTab("slicer")}
          >
            01 // Label Slicer
          </button>
          <button
            type="button"
            className={`guide-tab-btn ${tab === "profit" ? "active" : ""}`}
            onClick={() => setTab("profit")}
          >
            02 // Profit &amp; RTO
          </button>
          <button
            type="button"
            className={`guide-tab-btn ${tab === "tips" ? "active" : ""}`}
            onClick={() => setTab("tips")}
          >
            Printer &amp; Privacy FAQ
          </button>
        </div>

        <div className="guide-body">
          {tab === "slicer" && (
            <div className="guide-steps">
              <div className="guide-step-card">
                <span className="guide-step-num">01</span>
                <div>
                  <strong>Drop Raw Marketplace PDFs</strong>
                  <p>
                    Download your daily shipping labels from Meesho, Flipkart, Amazon, or Shiprocket and drop one or multiple PDFs together. Keep <em>Auto-Detect</em> selected.
                  </p>
                </div>
              </div>

              <div className="guide-step-card">
                <span className="guide-step-num">02</span>
                <div>
                  <strong>Instant Pre-Flight Safety Check</strong>
                  <p>
                    SOLSTICE scans your PDF locally before slicing—flagging password locks, already-cropped 4×6 files, or platform mismatches with a 1-click fix.
                  </p>
                </div>
              </div>

              <div className="guide-step-card">
                <span className="guide-step-num">03</span>
                <div>
                  <strong>Pack with Pick-List &amp; Print</strong>
                  <p>
                    Use the interactive checklist to tick SKUs as you pack, switch between <strong>4×6 Thermal</strong> or <strong>4-per-A4</strong> from the bottom dock, and download your sorted print PDF.
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === "profit" && (
            <div className="guide-steps">
              <div className="guide-step-card">
                <span className="guide-step-num">01</span>
                <div>
                  <strong>Upload Monthly Settlement Sheet</strong>
                  <p>
                    Drop your marketplace payment Excel (<code>.xlsx</code>) or CSV. SOLSTICE auto-detects multi-tab sheets and maps Meesho, Flipkart, Amazon, and Shiprocket headers.
                  </p>
                </div>
              </div>

              <div className="guide-step-card">
                <span className="guide-step-num">02</span>
                <div>
                  <strong>Enter Unit Buying Cost Once</strong>
                  <p>
                    Type your product cost in the <strong>Buying Cost (₹)</strong> column and set your packing cost per order. All costs auto-save in your browser for next month.
                  </p>
                </div>
              </div>

              <div className="guide-step-card">
                <span className="guide-step-num">03</span>
                <div>
                  <strong>Kill Loss SKUs &amp; Recover Claims</strong>
                  <p>
                    Filter by <strong>STOP / LOSS</strong> to spot SKUs bleeding RTO fees, then open <strong>Claim Recovery Tickets</strong> to copy zero-payout or weight-overcharge Order IDs.
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === "tips" && (
            <div className="guide-steps">
              <div className="guide-step-card">
                <span className="guide-step-num">🔒</span>
                <div>
                  <strong>100% Offline Privacy</strong>
                  <p>
                    Your buyer addresses, order counts, and profit margins never touch any external server. Everything runs inside your browser&apos;s local RAM.
                  </p>
                </div>
              </div>

              <div className="guide-step-card">
                <span className="guide-step-num">🖨️</span>
                <div>
                  <strong>Thermal Printer Tip (100% Crisp Barcodes)</strong>
                  <p>
                    When printing <code>4×6 Thermal</code> labels, set browser print scale to <strong>Actual Size (100%)</strong> and Margins to <strong>None</strong> so barcodes scan cleanly on first beep.
                  </p>
                </div>
              </div>

              <div className="guide-step-card">
                <span className="guide-step-num">⌨️</span>
                <div>
                  <strong>Quick Controls</strong>
                  <p>
                    Click any cropped label preview to inspect it fullscreen, press <code>Esc</code> to close any popup, and use the bottom dock to re-compile layouts instantly without re-uploading.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="guide-footer">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="tactile-btn primary"
              onClick={() => {
                onClose();
                onStartLabelDemo?.();
              }}
            >
              ▶ Try 12-Order Label Demo
            </button>
            <button
              type="button"
              className="tactile-btn secondary"
              onClick={() => {
                onClose();
                onSwitchToProfit?.();
              }}
            >
              Open Profit &amp; RTO Desk →
            </button>
          </div>
          <span className="guide-esc-hint">ESC to close</span>
        </div>
      </div>
    </div>
  );
}