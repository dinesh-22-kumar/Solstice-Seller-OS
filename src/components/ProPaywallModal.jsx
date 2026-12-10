import { useState } from "react";
import { activateProLicense, clearProLicense, getSavedLicense } from "../utils/licenseGate";

export default function ProPaywallModal({ open, featureName, onClose, onUnlocked }) {
  const existing = getSavedLicense();
  const [keyInput, setKeyInput] = useState(existing?.key || "");
  const [emailInput, setEmailInput] = useState(existing?.email || "");
  const [error, setError] = useState("");

  if (!open) return null;

  const handleUnlock = (e) => {
    e.preventDefault();
    const res = activateProLicense(keyInput, emailInput);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError("");
    onUnlocked?.(res.license);
    onClose();
  };

  const handleLock = () => {
    clearProLicense();
    setKeyInput("");
    onUnlocked?.(null);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="paywall-card" onClick={(e) => e.stopPropagation()}>
        <div className="paywall-head">
          <div>
            <div className="ribbon-label" style={{ color: "var(--solar)", marginBottom: 4 }}>
              SOLSTICE PRO // ₹299 / MONTH
            </div>
            <h3 style={{ fontFamily: "var(--font-display)", margin: 0, fontSize: "1.45rem" }}>
              Unlock {featureName || "CA Exports & Claims"}
            </h3>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        <ul className="paywall-perks">
          <li><strong>Free Forever:</strong> Multi-platform 4×6 label slicer, SKU sort &amp; Page 0 Pick-List</li>
          <li><strong>Pro ₹299/mo:</strong> 2-sheet CA Excel P&amp;L workbook (.xlsx) export</li>
          <li><strong>Pro ₹299/mo:</strong> Claim Recovery ticket CSV &amp; bulk dispute IDs</li>
        </ul>

        <form onSubmit={handleUnlock} className="paywall-form">
          <label>
            <span>SELLER EMAIL (FOR RECEIPT)</span>
            <input
              type="email"
              placeholder="seller@store.in"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
            />
          </label>

          <label>
            <span>PRO LICENSE KEY</span>
            <input
              type="text"
              placeholder="SOL-PRO-LAUNCH-2026"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              required
            />
          </label>

          {error && <div className="err-strip" style={{ marginTop: 0 }}>{error}</div>}

          <div className="paywall-actions">
            <button type="submit" className="tactile-btn primary">
              Activate Pro Key
            </button>
            {existing && (
              <button type="button" className="tactile-btn secondary" onClick={handleLock}>
                Lock Key
              </button>
            )}
          </div>
        </form>

        <div className="paywall-foot">
          Tip: Connect Razorpay / Lemon Squeezy webhook to a Cloudflare Worker before public billing so keys are issued &amp; verified server-side.
        </div>
      </div>
    </div>
  );
}