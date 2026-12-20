import { memo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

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
        {isArabic ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronLeft size={15} aria-hidden="true" />}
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
        {isArabic ? <ChevronLeft size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
      </button>
    </div>
  );
}

export default memo(Pagination);
