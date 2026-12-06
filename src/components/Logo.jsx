import { memo, useId } from "react";

function Logo({ small = false }) {
  const gradientId = useId();

  return (
    <div className={`brand-logo ${small ? "small" : ""}`}>
      <svg
        viewBox="0 0 60 60"
        className="brand-symbol"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#20C4E8" />
            <stop offset="100%" stopColor="#1769FF" />
          </linearGradient>
        </defs>

        <path
          d="M12 45 V15 L48 45 V15"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M7 35 Q30 3 53 24"
          fill="none"
          stroke="#20C4E8"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>

      {!small && (
        <div className="brand-text">
          <strong>NEXORA</strong>
          <span>SMART BUSINESS SOLUTIONS</span>
        </div>
      )}
    </div>
  );
}

export default memo(Logo);
