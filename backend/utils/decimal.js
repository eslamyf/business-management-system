const mongoose = require("mongoose");

/**
 * Exact decimal arithmetic using BigInt minor units.
 * Avoids IEEE-754 floating-point drift in accounting and tax calculations.
 */

function normalizeNumericString(value) {
  if (value === null || value === undefined || value === "") {
    return "0";
  }
  if (typeof value === "object" && value._bsontype === "Decimal128") {
    return value.toString();
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  const str = String(value).trim().replace(/,/g, "");
  if (!/^[-+]?(\d+(\.\d*)?|\.\d+)(e[-+]?\d+)?$/i.test(str)) {
    throw new Error(`Invalid decimal value: ${value}`);
  }
  if (/[eE]/.test(str)) {
    const num = Number(str);
    if (!Number.isFinite(num)) {
      throw new Error(`Non-finite decimal value: ${value}`);
    }
    return num.toFixed(10).replace(/\.?0+$/, "") || "0";
  }
  return str;
}

/**
 * Convert a decimal number/string into BigInt minor units at the given scale
 * using round half away from zero (standard commercial/accounting rounding).
 */
function toMinorUnits(value, scale = 2) {
  const raw = normalizeNumericString(value);
  const negative = raw.startsWith("-");
  const unsigned = raw.replace(/^[-+]/, "");
  const [intPartRaw = "0", fracPartRaw = ""] = unsigned.split(".");
  const intPart = intPartRaw || "0";

  const paddedFrac = fracPartRaw.padEnd(scale + 1, "0");
  const mainFrac = scale > 0 ? paddedFrac.slice(0, scale) : "";
  const nextDigit = Number(paddedFrac[scale] || "0");

  let units = BigInt(`${intPart}${mainFrac}` || "0");
  if (nextDigit >= 5) {
    units += 1n;
  }

  return negative ? -units : units;
}

/**
 * Convert BigInt minor units back to a fixed-scale decimal string.
 */
function fromMinorUnits(units, scale = 2) {
  const big = typeof units === "bigint" ? units : BigInt(units);
  if (scale === 0) return big.toString();
  const negative = big < 0n;
  const absStr = (negative ? -big : big).toString().padStart(scale + 1, "0");
  const intPart = absStr.slice(0, absStr.length - scale);
  const fracPart = absStr.slice(absStr.length - scale);
  return `${negative ? "-" : ""}${intPart}.${fracPart}`;
}

function roundDecimal(value, scale = 2) {
  return Number(fromMinorUnits(toMinorUnits(value, scale), scale));
}

function roundDecimalString(value, scale = 2) {
  return fromMinorUnits(toMinorUnits(value, scale), scale);
}

function addDecimals(values, scale = 2) {
  let total = 0n;
  for (const val of values) {
    total += toMinorUnits(val, scale);
  }
  return fromMinorUnits(total, scale);
}

function subDecimals(a, b, scale = 2) {
  return fromMinorUnits(toMinorUnits(a, scale) - toMinorUnits(b, scale), scale);
}

function mulDecimals(a, b, scale = 2) {
  // Multiply with high precision (scale 6) then round to target scale
  const highScale = 6;
  const aBig = toMinorUnits(a, highScale);
  const bBig = toMinorUnits(b, highScale);
  const product = aBig * bBig; // scaled by 10^(2*highScale)
  const productStr = fromMinorUnits(product, highScale * 2);
  return fromMinorUnits(toMinorUnits(productStr, scale), scale);
}

function divDecimals(a, b, scale = 2) {
  const highScale = 6;
  const aBig = toMinorUnits(a, highScale);
  const bBig = toMinorUnits(b, highScale);
  if (bBig === 0n) {
    throw new Error("Division by zero in decimal calculation");
  }
  const factor = 10n ** BigInt(scale + 2);
  const scaledQuotient = (aBig * factor) / bBig;
  const quotientStr = fromMinorUnits(scaledQuotient, scale + 2);
  return fromMinorUnits(toMinorUnits(quotientStr, scale), scale);
}

function isBalanced(totalDebit, totalCredit, scale = 2) {
  return toMinorUnits(totalDebit, scale) === toMinorUnits(totalCredit, scale);
}

function toDecimal128(value, scale = 2) {
  return mongoose.Types.Decimal128.fromString(roundDecimalString(value, scale));
}

function fromDecimal128(value, scale = 2) {
  if (value === null || value === undefined) return 0;
  return Number(roundDecimalString(value, scale));
}

function decimal128ToString(value, scale = 2) {
  if (value === null || value === undefined) return fromMinorUnits(0n, scale);
  return roundDecimalString(value, scale);
}

module.exports = {
  toMinorUnits,
  fromMinorUnits,
  roundDecimal,
  roundDecimalString,
  addDecimals,
  subDecimals,
  mulDecimals,
  divDecimals,
  isBalanced,
  toDecimal128,
  fromDecimal128,
  decimal128ToString,
};
