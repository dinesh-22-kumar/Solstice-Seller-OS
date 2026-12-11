import { useState, useEffect } from "react";
import { activateProLicense, clearProLicense, getSavedLicense } from "../utils/licenseGate";

const UPI_ID = "pdineshkumar295@okhdfcbank"; // Replace with your UPI ID
const WHATSAPP_NUM = "917904226746"; // Replace with 91 + your 10-digit WhatsApp number

export default function ProPaywallModal({ open, featureName, onClose, onUnlocked }) {
  const existing = getSavedLicense();
  const [keyInput, setKeyInput] = useState(existing?.key || "");
  const [emailInput, setEmailInput] = useState(existing?.email || "");
  const [error, setError] = useState("");
  const [copiedUpi, setCopiedUpi] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const whatsappHref = `https://wa.me/${WHATSAPP_NUM}?text=${encodeURIComponent(
    "Hi, I want SOLSTICE Pro (₹299/mo). Sharing my UPI payment reference for instant key activation."
  )}`;

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {}
  };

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

        <div className="paywall-foot paywall-activation-box">
          <span>Need a Pro Key (₹299/mo)? Pay via UPI &amp; message on WhatsApp for instant activation.</span>
          <div className="paywall-quick-btns">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="mini-desk-btn primary"
              style={{ textDecoration: "none" }}
            >
              WhatsApp for Pro Key →
            </a>
            <button type="button" className="mini-desk-btn" onClick={handleCopyUpi}>
              {copiedUpi ? "✓ UPI Copied" : `Copy UPI: ${UPI_ID}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}