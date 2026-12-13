import { memo, useId } from "react";
import { useLanguage } from "../context/languageContext";

function Logo({ small = false }) {
  const gradientId = useId();
  const { language } = useLanguage();
  const ar = language === "ar";

  return (
    <div className={`brand-logo ${small ? "small" : ""}`}>
      <svg
        viewBox="0 0 60 60"
        className="brand-symbol"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2684ff" />
            <stop offset="100%" stopColor="#1769ff" />
          </linearGradient>
        </defs>

        <rect
          x="4"
          y="4"
          width="52"
          height="52"
          rx="12"
          fill={`url(#${gradientId})`}
        />
        <path
          d="M16 42 V20 L30 33 L44 20 V42"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16 14 H44"
          fill="none"
          stroke="#bfdbfe"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>

      {!small && (
        <div className="brand-text">
          <strong>{ar ? "ميزان" : "Mizan"}</strong>
          <span>{ar ? "إدارة الحسابات والمخازن" : "ERP & BUSINESS SUITE"}</span>
        </div>
      )}
    </div>
  );
}

export default memo(Logo);
