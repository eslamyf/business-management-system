import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";

export default function PosWorkspace() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const ar = language === "ar";
  const toast = useToast();
  const [tab, setTab] = useState("pos");
  const [shifts, setShifts] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [shiftForm, setShiftForm] = useState({
    name: ar ? "وردية الصباح" : "Morning Shift",
    shiftDate: new Date().toISOString().slice(0, 10),
    openingCash: "",
  });

  const fetchPosData = useCallback(async () => {
    const params = new URLSearchParams();
    if (fromDate) params.set("fromDate", fromDate);
    if (toDate) params.set("toDate", toDate);
    const [shiftRes, docRes] = await Promise.all([
      api.get(`/erp-sales/pos/shifts${params.size ? `?${params}` : ""}`),
      api.get("/erp-sales/documents?limit=300"),
    ]);
    return {
      shifts: shiftRes.data || [],
      documents: docRes.data?.items || [],
    };
  }, [fromDate, toDate]);

  const reload = useCallback(async () => {
    const data = await fetchPosData();
    setShifts(data.shifts);
    setDocuments(data.documents);
  }, [fetchPosData]);

  useEffect(() => {
    let active = true;
    fetchPosData()
      .then((data) => {
        if (active) {
          setShifts(data.shifts);
          setDocuments(data.documents);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fetchPosData]);

  const openShift = async () => {
    try {
      await api.post("/erp-sales/pos/shifts", {
        name: shiftForm.name,
        shiftDate: shiftForm.shiftDate,
        openingCash: Number(shiftForm.openingCash || 0),
      });
      toast.success(ar ? "تم فتح الوردية" : "Shift opened");
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    }
  };

  const closeShift = async (shift) => {
    const closingCash = window.prompt(ar ? "نقد الخزينة عند الإغلاق" : "Closing cash", "0");
    if (closingCash === null) return;
    try {
      await api.post(`/erp-sales/pos/shifts/${shift.id}/close`, { closingCash: Number(closingCash) });
      toast.success(ar ? "تم إغلاق الوردية ولا يمكن إعادة فتحها" : "Shift closed and cannot be reopened");
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    }
  };

  const reports = useMemo(() => shifts.map((shift) => {
    const shiftDocs = documents.filter((doc) => String(doc.shiftId || "") === String(shift.id));
    const sales = shiftDocs.filter((doc) => doc.documentType !== "CREDIT_NOTE").reduce((sum, doc) => sum + Number(doc.grandTotal || 0), 0);
    const returns = shiftDocs.filter((doc) => doc.documentType === "CREDIT_NOTE").reduce((sum, doc) => sum + Number(doc.grandTotal || 0), 0);
    return { shift, sales, returns, net: sales - returns, invoices: shiftDocs };
  }), [shifts, documents]);

  return (
    <div className="page-container" dir={ar ? "rtl" : "ltr"}>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div><h1 className="page-title">{ar ? "نقاط البيع والورديات" : "POS & Shifts"}</h1></div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className={tab === "pos" ? "primary-btn" : "secondary-btn"} onClick={() => setTab("pos")}>{ar ? "POS" : "POS"}</button>
          <button type="button" className={tab === "reports" ? "primary-btn" : "secondary-btn"} onClick={() => setTab("reports")}>{ar ? "تقارير الورديات" : "Shift Reports"}</button>
        </div>
      </div>

      <div className="panel" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end", marginBottom: 16 }}>
        <label>{ar ? "من" : "From"}<input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></label>
        <label>{ar ? "إلى" : "To"}<input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></label>
      </div>

      {tab === "pos" ? (
        <>
          <div className="panel" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, marginBottom: 16 }}>
            <label>{ar ? "تاريخ الوردية" : "Shift date"}<input type="date" value={shiftForm.shiftDate} onChange={(e) => setShiftForm((p) => ({ ...p, shiftDate: e.target.value }))} /></label>
            <label>{ar ? "عهدة الكاشير" : "Cashier custody"}<input type="number" min="0" value={shiftForm.openingCash} onChange={(e) => setShiftForm((p) => ({ ...p, openingCash: e.target.value }))} /></label>
            <label>{ar ? "اسم الوردية" : "Shift name"}<input value={shiftForm.name} onChange={(e) => setShiftForm((p) => ({ ...p, name: e.target.value }))} /></label>
            <label>{ar ? "اسم الكاشير" : "Cashier"}<input value={user?.name || ""} disabled /></label>
            <button type="button" className="primary-btn" style={{ alignSelf: "end" }} onClick={openShift}><AppIcon name="fa-solid fa-plus" size={15} /> {ar ? "إضافة وردية" : "Add Shift"}</button>
          </div>

          <div className="table-wrapper panel">
            <table className="data-table">
              <thead><tr><th>{ar ? "الوردية" : "Shift"}</th><th>{ar ? "التاريخ" : "Date"}</th><th>{ar ? "الكاشير" : "Cashier"}</th><th>{ar ? "الحالة" : "Status"}</th><th>{ar ? "إجراء" : "Action"}</th></tr></thead>
              <tbody>{shifts.map((shift) => <tr key={shift.id}>
                <td>{shift.name}</td><td>{shift.shiftDate}</td><td>{shift.cashierName}</td><td>{shift.status}</td>
                <td>{shift.status === "OPEN" ? <button type="button" className="secondary-btn" onClick={() => closeShift(shift)}>{ar ? "إغلاق الوردية" : "Close Shift"}</button> : "-"}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="table-wrapper panel">
          <table className="data-table">
            <thead><tr><th>{ar ? "الوردية" : "Shift"}</th><th>{ar ? "الكاشير" : "Cashier"}</th><th>{ar ? "المبيعات" : "Sales"}</th><th>{ar ? "المرتجعات" : "Returns"}</th><th>{ar ? "الصافي" : "Net"}</th><th>{ar ? "تفاصيل الفواتير" : "Invoice Details"}</th></tr></thead>
            <tbody>{reports.map(({ shift, sales, returns, net, invoices }) => <tr key={shift.id}>
              <td>{shift.name}</td><td>{shift.cashierName}</td><td>{sales.toFixed(2)}</td><td>{returns.toFixed(2)}</td><td>{net.toFixed(2)}</td>
              <td>{invoices.map((doc) => <div key={doc.id}>{doc.invoiceNumber} · {Number(doc.grandTotal || 0).toFixed(2)}</div>)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
