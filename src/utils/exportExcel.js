import { getTodayDate, sanitizeSpreadsheetText } from "./formatters";

/**
 * Lazily loads SheetJS (`xlsx`) only when the user actually exports,
 * keeping ~400 KB out of the initial application bundle.
 */
export async function exportStockMovementsToExcel({
  movements,
  isArabic,
  getMovementLabel,
  getQuantityLabel,
  getReferenceLabel,
}) {
  if (!movements || movements.length === 0) return;

  const XLSX = await import("xlsx");

  const excelData = movements.map((movement) => ({
    [isArabic ? "المنتج" : "Product"]: sanitizeSpreadsheetText(
      movement.productName || "-"
    ),
    [isArabic ? "نوع الحركة" : "Movement"]: sanitizeSpreadsheetText(
      getMovementLabel(movement)
    ),
    [isArabic ? "الكمية" : "Quantity"]: getQuantityLabel(movement),
    [isArabic ? "قبل الحركة" : "Before"]: Number(movement.stockBefore || 0),
    [isArabic ? "بعد الحركة" : "After"]: Number(movement.stockAfter || 0),
    [isArabic ? "المرجع" : "Reference"]: sanitizeSpreadsheetText(
      getReferenceLabel(movement)
    ),
    [isArabic ? "التاريخ" : "Date"]: movement.date || "-",
  }));

  const worksheet = XLSX.utils.json_to_sheet(excelData);
  const workbook = XLSX.utils.book_new();

  worksheet["!views"] = [
    {
      rightToLeft: isArabic,
      showGridLines: false,
    },
  ];

  worksheet["!cols"] = [
    { wch: 25 },
    { wch: 22 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
    { wch: 18 },
  ];

  XLSX.utils.book_append_sheet(
    workbook,
    worksheet,
    isArabic ? "حركات المخزون" : "Stock Movements"
  );

  XLSX.writeFile(
    workbook,
    `NEXORA-Stock-Movements-${getTodayDate()}.xlsx`
  );
}
