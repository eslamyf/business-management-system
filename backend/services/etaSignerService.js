const crypto = require("crypto");

/**
 * Abstract ETA Digital Signer Interface.
 * - MOCK_DEV: deterministic SHA-256 canonical digest for Pre-Prod / automated testing.
 * - LOCAL_AGENT / HSM: calls local USB Token / HSM signing service over HTTP.
 */

function canonicalizeEtaDocument(obj) {
  if (obj === null || typeof obj !== "object") {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => canonicalizeEtaDocument(item)).join("");
  }
  return Object.keys(obj)
    .sort()
    .map((key) => `"${key.toUpperCase()}"${canonicalizeEtaDocument(obj[key])}`)
    .join("");
}

async function signEtaDocument(documentPayload, etaConfig = {}) {
  const mode = etaConfig.signerMode || "MOCK_DEV";

  if (mode === "LOCAL_AGENT" || mode === "HSM") {
    const url = etaConfig.signerAgentUrl || "http://127.0.0.1:7777/sign";
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ document: documentPayload }),
    });
    if (!response.ok) {
      throw new Error(`Local ETA Signer Agent failed with HTTP ${response.status}`);
    }
    const result = await response.json();
    return {
      signatureType: "I",
      value: result.signature || result.value,
      mode,
    };
  }

  // MOCK_DEV deterministic canonical hash (for Pre-Prod dry runs & tests only)
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_ETA_MOCK_SIGNER !== "true"
  ) {
    throw new Error(
      "ETA MOCK_DEV signer is disabled in production. Configure LOCAL_AGENT or HSM signer."
    );
  }
  const canonical = canonicalizeEtaDocument(documentPayload);
  const digest = crypto.createHash("sha256").update(canonical, "utf8").digest("base64");
  return {
    signatureType: "I",
    value: `MOCK_CADES_BES_${digest}`,
    mode: "MOCK_DEV",
  };
}

module.exports = {
  canonicalizeEtaDocument,
  signEtaDocument,
};
