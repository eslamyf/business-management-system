const test = require("node:test");
const assert = require("node:assert/strict");
const {
  toMinorUnits,
  fromMinorUnits,
  addDecimals,
  subDecimals,
  mulDecimals,
  divDecimals,
  isBalanced,
} = require("../utils/decimal");
const { tafqeetEGP, tafqeetEGPEn } = require("../utils/tafqeet");

test("Exact decimal math avoids IEEE-754 floating-point drift", () => {
  assert.equal(addDecimals([0.1, 0.2]), "0.30");
  assert.equal(subDecimals("1000.00", "999.99"), "0.01");
  assert.equal(mulDecimals("199.99", "0.14"), "28.00"); // 27.9986 -> 28.00
  assert.equal(divDecimals("100", "3"), "33.33");
  assert.equal(toMinorUnits("1234.565", 2), 123457n); // round half away from zero
  assert.equal(fromMinorUnits(123457n, 2), "1234.57");
  assert.equal(isBalanced("1140.00", addDecimals(["1000.00", "140.00"])), true);
  assert.equal(isBalanced("1140.00", "1139.99"), false);
});

test("Arabic EGP Tafqeet covers zero, singular, dual, plural, accusative, thousands, millions, and piasters", () => {
  assert.equal(tafqeetEGP(0), "فقط صفر جنيه لا غير");
  assert.equal(tafqeetEGP(1), "فقط جنيه واحد لا غير");
  assert.equal(tafqeetEGP(2), "فقط جنيهان لا غير");
  assert.equal(tafqeetEGP(5), "فقط خمسة جنيهات لا غير");
  assert.equal(tafqeetEGP(10), "فقط عشرة جنيهات لا غير");
  assert.equal(tafqeetEGP(11), "فقط أحد عشر جنيهًا لا غير");
  assert.equal(tafqeetEGP(25.5), "فقط خمسة وعشرون جنيهًا وخمسون قرشًا لا غير");
  assert.equal(tafqeetEGP(100), "فقط مائة جنيه لا غير");
  assert.equal(tafqeetEGP(200), "فقط مائتان جنيه لا غير");
  assert.equal(tafqeetEGP(1000), "فقط ألف جنيه لا غير");
  assert.equal(tafqeetEGP(2000), "فقط ألفان جنيه لا غير");
  assert.equal(tafqeetEGP(5000), "فقط خمسة آلاف جنيه لا غير");
  assert.equal(tafqeetEGP(1000000), "فقط مليون جنيه لا غير");
  assert.equal(tafqeetEGP(2000000), "فقط مليونان جنيه لا غير");
  assert.equal(tafqeetEGP(0.01), "فقط قرش واحد لا غير");
  assert.equal(tafqeetEGP(0.02), "فقط قرشان لا غير");
  assert.equal(tafqeetEGP(0.05), "فقط خمسة قروش لا غير");
  assert.equal(tafqeetEGP(0.75), "فقط خمسة وسبعون قرشًا لا غير");
  assert.equal(
    tafqeetEGP(1250.25, { includeNationality: true }),
    "فقط ألف ومائتان وخمسون جنيهًا مصريًا وخمسة وعشرون قرشًا لا غير"
  );
});

test("English EGP Tafqeet formats pounds and piasters accurately", () => {
  assert.equal(tafqeetEGPEn(0), "Zero Egyptian Pounds Only");
  assert.equal(tafqeetEGPEn(1), "One Egyptian Pound Only");
  assert.equal(tafqeetEGPEn(25.5), "Twenty-Five Egyptian Pounds and Fifty Piasters Only");
  assert.equal(tafqeetEGPEn(1000000.01), "One Million Egyptian Pounds and One Piaster Only");
});
