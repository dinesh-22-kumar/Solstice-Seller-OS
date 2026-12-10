export const PLATFORMS = {
    auto: {
        id: "auto",
        name: "Auto-Detect",
        tag: "SMART",
        accent: "#F59E0B",
    },
    meesho: {
        id: "meesho",
        name: "Meesho",
        tag: "A4 -> 4x6",
        accent: "#F472B6",
        detectPatterns: [/meesho/i, /valmo/i, /sub\s*order\s*no/i, /fashnear/i],
        invoiceAnchors: [/tax\s*invoice/i, /original\s*for\s*recipient/i, /bill\s*to/i],
        defaultBottomRatio: 0.48,
        couriers: ["Valmo", "Delhivery", "XpressBees", "Shadowfax", "Ecom Express", "BlueDart"],
    },
    flipkart: {
        id: "flipkart",
        name: "Flipkart / Shopsy",
        tag: "2-IN-1",
        accent: "#60A5FA",
        detectPatterns: [/flipkart/i, /shopsy/i, /e-?kart/i, /fmpp|od\d{12,}/i],
        invoiceAnchors: [/tax\s*invoice/i, /not\s*for\s*resale/i, /ordered\s*through/i],
        defaultBottomRatio: 0.52,
        couriers: ["E-Kart", "Delhivery", "Shadowfax", "XpressBees", "BlueDart"],
    },
    amazon: {
        id: "amazon",
        name: "Amazon India",
        tag: "EASY SHIP",
        accent: "#FB923C",
        detectPatterns: [/amazon/i, /easy\s*ship/i, /ats\s*pl/i, /asin/i],
        invoiceAnchors: [/tax\s*invoice/i, /bill\s*of\s*supply/i],
        skipPureInvoicePages: true,
        defaultBottomRatio: 0.36,
        couriers: ["ATS Easy Ship", "BlueDart", "Delhivery", "India Post"],
    },
    shiprocket: {
        id: "shiprocket",
        name: "Shiprocket / D2C",
        tag: "D2C",
        accent: "#A78BFA",
        detectPatterns: [/shiprocket/i, /nimbuspost/i, /ship\s*to/i, /awb#/i],
        invoiceAnchors: [/tax\s*invoice/i, /invoice\s*details/i, /terms\s*&?\s*conditions/i],
        defaultBottomRatio: 0.44,
        couriers: ["Delhivery", "BlueDart", "DTDC", "XpressBees", "Ekart", "Shadowfax"],
    },
};

export function detectPlatformFromText(fullText) {
    const sample = fullText || "";
    for (const key of ["meesho", "flipkart", "amazon", "shiprocket"]) {
        const cfg = PLATFORMS[key];
        if (cfg.detectPatterns.some((rx) => rx.test(sample))) {
            return key;
        }
    }
    return "meesho";
}

export function extractOrderMetadata(fullText, platformId, pageIndex) {
    const text = fullText || "";
    const cfg = PLATFORMS[platformId] || PLATFORMS.meesho;

    // 1. Detect Courier
    let courier = "Standard Courier";
    for (const c of cfg.couriers || []) {
        if (new RegExp(c.replace(/\s+/g, "\\s*"), "i").test(text)) {
            courier = c;
            break;
        }
    }

    // 2. Detect SKU
    let sku = "";
    const skuMatch =
        text.match(/SKU\s*(?:ID|Code)?\s*[:#|-]?\s*([A-Z0-9][A-Z0-9._/-]{2,28})/i) ||
        text.match(/Product\s*Code\s*[:#|-]?\s*([A-Z0-9][A-Z0-9._/-]{2,28})/i) ||
        text.match(/\b([A-Z]{2,6}-[A-Z0-9]{2,6}(?:-[A-Z0-9]{1,5})?)\b/);
    if (skuMatch && skuMatch[1]) {
        sku = skuMatch[1].trim().toUpperCase();
    } else {
        sku = `UNMAPPED-SKU-${String(pageIndex + 1).padStart(2, "0")}`;
    }

    // 3. Detect Size (optional — strict word boundary so 'STD' never matches 'S')
    const sizeMatch = text.match(/Size\s*[:|-]?\s*\b(STD|Standard|Free\s*Size|One\s*Size|3XL|XXL|XL|XS|S|M|L|\d{2})\b/i);
    const size = sizeMatch ? sizeMatch[1].toUpperCase() : "";

    // 4. Detect Quantity
    const qtyMatch = text.match(/(?:Qty|Quantity)\s*[:|-]?\s*(\d{1,3})/i);
    const qty = qtyMatch ? Math.max(1, parseInt(qtyMatch[1], 10)) : 1;

    // 5. Detect Payment Mode (COD vs Prepaid)
    const isCod = /\bCOD\b|Cash\s*on\s*Delivery/i.test(text);
    const paymentMode = isCod ? "COD" : "PREPAID";

    // 6. Detect Pure Invoice Page (primarily Amazon alternate-page PDFs)
    const isPureInvoice =
        Boolean(cfg.skipPureInvoicePages) &&
        /tax\s*invoice/i.test(text) &&
        !/awb|track|ship\s*to|routing/i.test(text);

    return {
        courier,
        sku,
        size,
        qty,
        paymentMode,
        isPureInvoice,
    };
}