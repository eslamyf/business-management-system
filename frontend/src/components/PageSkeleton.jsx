import { SkeletonBox } from "skullet/react";

const ROW_COUNT = [0, 1, 2, 3, 4, 5];
const KPI_COUNT = [0, 1, 2, 3];

export default function PageSkeleton({ label = "جاري التحميل...", variant = "page" }) {
  if (variant === "section") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={label}
        style={{ display: "grid", gap: "12px", padding: "16px 0" }}
      >
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <SkeletonBox width={180} height={34} radius="8px" />
          <SkeletonBox width={120} height={34} radius="8px" />
          <SkeletonBox width={96} height={34} radius="8px" />
        </div>
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            style={{
              display: "grid",
              gridTemplateColumns: "1.4fr 1fr 0.9fr 0.7fr",
              gap: "12px",
              padding: "12px 14px",
              borderRadius: "10px",
              border: "1px solid #eef2f7",
              background: "#fff",
            }}
          >
            <SkeletonBox width="78%" height={14} radius="6px" />
            <SkeletonBox width="62%" height={14} radius="6px" />
            <SkeletonBox width="50%" height={14} radius="6px" />
            <SkeletonBox width="70%" height={14} radius="6px" />
          </div>
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  if (variant === "auth") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={label}
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          background: "#f4f7fb",
        }}
      >
        <div
          style={{
            width: "min(420px, 100%)",
            display: "grid",
            gap: "16px",
            padding: "28px",
            borderRadius: "16px",
            background: "#fff",
            border: "1px solid #e5ecf4",
            boxShadow: "0 12px 32px rgba(15, 23, 42, 0.06)",
          }}
        >
          <SkeletonBox width={48} height={48} radius="12px" />
          <SkeletonBox width="55%" height={20} radius="8px" />
          <SkeletonBox width="80%" height={13} radius="6px" />
          <SkeletonBox width="100%" height={40} radius="10px" />
          <SkeletonBox width="100%" height={40} radius="10px" />
          <SkeletonBox width="100%" height={42} radius="10px" />
        </div>
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      style={{ display: "grid", gap: "18px", padding: "4px 0" }}
    >
      {/* Header card */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          padding: "18px 20px",
          borderRadius: "14px",
          background: "#fff",
          border: "1px solid #e5ecf4",
        }}
      >
        <div style={{ display: "grid", gap: "8px", minWidth: "220px", flex: 1 }}>
          <SkeletonBox width="38%" height={20} radius="8px" />
          <SkeletonBox width="60%" height={13} radius="6px" />
        </div>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <SkeletonBox width={104} height={36} radius="9px" />
          <SkeletonBox width={128} height={36} radius="9px" />
        </div>
      </div>

      {/* KPI strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: "14px",
        }}
      >
        {KPI_COUNT.map((idx) => (
          <div
            key={idx}
            style={{
              display: "grid",
              gap: "10px",
              padding: "16px 18px",
              borderRadius: "14px",
              background: "#fff",
              border: "1px solid #e5ecf4",
            }}
          >
            <SkeletonBox width="52%" height={12} radius="6px" />
            <SkeletonBox width="68%" height={24} radius="8px" />
          </div>
        ))}
      </div>

      {/* Table / content card */}
      <div
        style={{
          display: "grid",
          gap: "14px",
          padding: "18px 20px",
          borderRadius: "14px",
          background: "#fff",
          border: "1px solid #e5ecf4",
        }}
      >
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <SkeletonBox width={96} height={34} radius="8px" />
            <SkeletonBox width={110} height={34} radius="8px" />
            <SkeletonBox width={90} height={34} radius="8px" />
          </div>
          <SkeletonBox width={220} height={34} radius="8px" />
        </div>

        <div style={{ display: "grid", gap: "10px" }}>
          {ROW_COUNT.map((idx) => (
            <div
              key={idx}
              style={{
                display: "grid",
                gridTemplateColumns: "1.5fr 1fr 0.9fr 0.8fr 0.6fr",
                gap: "12px",
                alignItems: "center",
                padding: "12px 10px",
                borderRadius: "8px",
                borderBottom: "1px solid #f1f5f9",
              }}
            >
              <SkeletonBox width={idx % 2 === 0 ? "82%" : "68%"} height={14} radius="6px" />
              <SkeletonBox width="65%" height={14} radius="6px" />
              <SkeletonBox width="55%" height={14} radius="6px" />
              <SkeletonBox width="60%" height={14} radius="6px" />
              <SkeletonBox width="70%" height={24} radius="999px" />
            </div>
          ))}
        </div>
      </div>

      <span className="sr-only">{label}</span>
    </div>
  );
}
