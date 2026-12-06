import { memo } from "react";

function Pagination({ currentPage, totalPages, onPageChange, isArabic }) {
  if (totalPages <= 1) return null;

  return (
    <div className="pagination-controls" role="navigation" aria-label={isArabic ? "ترقيم الصفحات" : "Pagination"}>
      <button
        type="button"
        className="pagination-btn"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(currentPage - 1)}
      >
        <i className={`fa-solid ${isArabic ? "fa-chevron-right" : "fa-chevron-left"}`} aria-hidden="true" />
        <span>{isArabic ? "السابق" : "Prev"}</span>
      </button>

      <span className="pagination-info">
        {isArabic
          ? `صفحة ${currentPage} من ${totalPages}`
          : `Page ${currentPage} of ${totalPages}`}
      </span>

      <button
        type="button"
        className="pagination-btn"
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(currentPage + 1)}
      >
        <span>{isArabic ? "التالي" : "Next"}</span>
        <i className={`fa-solid ${isArabic ? "fa-chevron-left" : "fa-chevron-right"}`} aria-hidden="true" />
      </button>
    </div>
  );
}

export default memo(Pagination);
