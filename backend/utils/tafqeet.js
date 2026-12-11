const { toMinorUnits } = require("./decimal");

/**
 * Arabic & English Number-to-Words (Tafqeet) for Egyptian Pound (EGP) and Piasters.
 * Handles masculine/feminine agreement, dual forms, plural (3-10), accusative (11-99),
 * zero, thousands, millions, and billions.
 */

// For masculine nouns ("جنيه", "قرش"):
// 1-2 agree (masculine: واحد/اثنان), 3-9 disagree (feminine: ثلاثة..تسعة)
const AR_ONES_MASC_NOUN = [
  "",
  "واحد",
  "اثنان",
  "ثلاثة",
  "أربعة",
  "خمسة",
  "ستة",
  "سبعة",
  "ثمانية",
  "تسعة",
];

const AR_TEENS_MASC_NOUN = [
  "عشرة",
  "أحد عشر",
  "اثنا عشر",
  "ثلاثة عشر",
  "أربعة عشر",
  "خمسة عشر",
  "ستة عشر",
  "سبعة عشر",
  "ثمانية عشر",
  "تسعة عشر",
];

const AR_TENS = [
  "",
  "عشرة",
  "عشرون",
  "ثلاثون",
  "أربعون",
  "خمسون",
  "ستون",
  "سبعون",
  "ثمانون",
  "تسعون",
];

const AR_HUNDREDS = [
  "",
  "مائة",
  "مائتان",
  "ثلاثمائة",
  "أربعمائة",
  "خمسمائة",
  "ستمائة",
  "سبعمائة",
  "ثمانمائة",
  "تسعمائة",
];

function convertThreeDigitsAr(n) {
  if (n === 0) return "";
  const parts = [];
  const hundreds = Math.floor(n / 100);
  const remainder = n % 100;

  if (hundreds > 0) {
    parts.push(AR_HUNDREDS[hundreds]);
  }

  if (remainder > 0) {
    if (remainder < 10) {
      parts.push(AR_ONES_MASC_NOUN[remainder]);
    } else if (remainder < 20) {
      parts.push(AR_TEENS_MASC_NOUN[remainder - 10]);
    } else {
      const ones = remainder % 10;
      const tens = Math.floor(remainder / 10);
      if (ones > 0) {
        parts.push(`${AR_ONES_MASC_NOUN[ones]} و${AR_TENS[tens]}`);
      } else {
        parts.push(AR_TENS[tens]);
      }
    }
  }

  return parts.join(" و");
}

function formatScaleGroupAr(n, singular, dual, plural, accusative) {
  if (n === 0) return "";
  if (n === 1) return singular;
  if (n === 2) return dual;
  const lastTwo = n % 100;
  if (n >= 3 && n <= 10) {
    return `${convertThreeDigitsAr(n)} ${plural}`;
  }
  if (lastTwo >= 3 && lastTwo <= 10) {
    return `${convertThreeDigitsAr(n)} ${plural}`;
  }
  if (lastTwo >= 11 && lastTwo <= 99) {
    return `${convertThreeDigitsAr(n)} ${accusative}`;
  }
  return `${convertThreeDigitsAr(n)} ${singular}`;
}

function integerToWordsAr(num) {
  if (num === 0n) return "صفر";

  const billions = Number(num / 1_000_000_000n);
  const millions = Number((num % 1_000_000_000n) / 1_000_000n);
  const thousands = Number((num % 1_000_000n) / 1_000n);
  const ones = Number(num % 1_000n);

  const parts = [];
  if (billions > 0) {
    parts.push(formatScaleGroupAr(billions, "مليار", "ملياران", "مليارات", "مليارًا"));
  }
  if (millions > 0) {
    parts.push(formatScaleGroupAr(millions, "مليون", "مليونان", "ملايين", "مليونًا"));
  }
  if (thousands > 0) {
    parts.push(formatScaleGroupAr(thousands, "ألف", "ألفان", "آلاف", "ألفًا"));
  }
  if (ones > 0) {
    parts.push(convertThreeDigitsAr(ones));
  }

  return parts.join(" و");
}

function formatCurrencyUnitAr(num, forms) {
  // forms: { singular, singularOne, dual, plural, accusative }
  if (num === 0n) return `صفر ${forms.singular}`;
  if (num === 1n) return forms.singularOne;
  if (num === 2n) return forms.dual;

  const lastTwo = Number(num % 100n);
  const words = integerToWordsAr(num);

  if (num >= 3n && num <= 10n) {
    return `${words} ${forms.plural}`;
  }
  if (lastTwo >= 11 && lastTwo <= 99) {
    return `${words} ${forms.accusative}`;
  }
  if (lastTwo >= 3 && lastTwo <= 10) {
    return `${words} ${forms.plural}`;
  }
  return `${words} ${forms.singular}`;
}

const EGP_POUND_FORMS = {
  singular: "جنيه",
  singularOne: "جنيه واحد",
  dual: "جنيهان",
  plural: "جنيهات",
  accusative: "جنيهًا",
};

const EGP_POUND_FULL_FORMS = {
  singular: "جنيه مصري",
  singularOne: "جنيه مصري واحد",
  dual: "جنيهان مصريان",
  plural: "جنيهات مصرية",
  accusative: "جنيهًا مصريًا",
};

const EGP_PIASTER_FORMS = {
  singular: "قرش",
  singularOne: "قرش واحد",
  dual: "قرشان",
  plural: "قروش",
  accusative: "قرشًا",
};

/**
 * Arabic Tafqeet for EGP.
 * Example: tafqeetEGP(25.5) -> "فقط خمسة وعشرون جنيهًا وخمسون قرشًا لا غير"
 */
function tafqeetEGP(amount, options = {}) {
  const { includeNationality = false } = options;
  const totalPiasters = toMinorUnits(amount, 2);
  const negative = totalPiasters < 0n;
  const absPiasters = negative ? -totalPiasters : totalPiasters;

  const pounds = absPiasters / 100n;
  const piasters = absPiasters % 100n;

  const poundForms = includeNationality ? EGP_POUND_FULL_FORMS : EGP_POUND_FORMS;

  if (pounds === 0n && piasters === 0n) {
    return `فقط صفر ${poundForms.singular} لا غير`;
  }

  const parts = [];
  if (pounds > 0n) {
    parts.push(formatCurrencyUnitAr(pounds, poundForms));
  }
  if (piasters > 0n) {
    parts.push(formatCurrencyUnitAr(piasters, EGP_PIASTER_FORMS));
  }

  const signPrefix = negative ? "سالب " : "";
  return `فقط ${signPrefix}${parts.join(" و")} لا غير`;
}

// --- English Tafqeet ---

const EN_ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const EN_TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function convertThreeDigitsEn(n) {
  if (n === 0) return "";
  const parts = [];
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;

  if (hundreds > 0) {
    parts.push(`${EN_ONES[hundreds]} Hundred`);
  }
  if (rem > 0) {
    if (rem < 20) {
      parts.push(EN_ONES[rem]);
    } else {
      const tens = Math.floor(rem / 10);
      const ones = rem % 10;
      parts.push(ones > 0 ? `${EN_TENS[tens]}-${EN_ONES[ones]}` : EN_TENS[tens]);
    }
  }
  return parts.join(" ");
}

function integerToWordsEn(num) {
  if (num === 0n) return "Zero";
  const scales = [
    { divisor: 1_000_000_000n, label: "Billion" },
    { divisor: 1_000_000n, label: "Million" },
    { divisor: 1_000n, label: "Thousand" },
    { divisor: 1n, label: "" },
  ];

  let remaining = num;
  const parts = [];
  for (const { divisor, label } of scales) {
    const chunk = Number(remaining / divisor);
    remaining %= divisor;
    if (chunk > 0) {
      parts.push(label ? `${convertThreeDigitsEn(chunk)} ${label}` : convertThreeDigitsEn(chunk));
    }
  }
  return parts.join(" ");
}

function tafqeetEGPEn(amount) {
  const totalPiasters = toMinorUnits(amount, 2);
  const negative = totalPiasters < 0n;
  const absPiasters = negative ? -totalPiasters : totalPiasters;
  const pounds = absPiasters / 100n;
  const piasters = absPiasters % 100n;

  if (pounds === 0n && piasters === 0n) {
    return "Zero Egyptian Pounds Only";
  }

  const parts = [];
  if (pounds > 0n) {
    const unit = pounds === 1n ? "Egyptian Pound" : "Egyptian Pounds";
    parts.push(`${integerToWordsEn(pounds)} ${unit}`);
  }
  if (piasters > 0n) {
    const unit = piasters === 1n ? "Piaster" : "Piasters";
    parts.push(`${integerToWordsEn(piasters)} ${unit}`);
  }

  const prefix = negative ? "Minus " : "";
  return `${prefix}${parts.join(" and ")} Only`;
}

module.exports = {
  tafqeetEGP,
  tafqeetEGPEn,
};
