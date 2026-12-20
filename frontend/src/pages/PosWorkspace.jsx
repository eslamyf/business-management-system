import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";

export default function PosWorkspace() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const ar = language === "ar";
  const toast = useToast();

  const isCashier = user?.role === "cashier";
  const isLinkedRep = Boolean(user?.representativeId);
  const canOpenShift = isCashier && isLinkedRep;

  const [tab, setTab] = useState("pos");
  const [shifts, setShifts] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [closingShift, setClosingShift] = useState(null);
  const [closingCash, setClosingCash] = useState("0");
  const [showOpenModal, setShowOpenModal] = useState(false);

  const [shiftForm, setShiftForm] = useState({
    name: ar ? "وردية الصباح" : "Morning Shift",
    shiftDate: new Date().toISOString().slice(0, 10),
    startTime: "09:00",
    endTime: "17:00",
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
      shifts: Array.isArray(shiftRes.data) ? shiftRes.data : [],
      documents: Array.isArray(docRes.data?.items) ? docRes.data.items : [],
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

  const openShift = async (e) => {
    e?.preventDefault();
    if (!isCashier) {
      toast.error(ar ? "يوزر الكاشير فقط هو المخول بفتح الورديات." : "Only a cashier can open shifts.");
      return;
    }
    if (!isLinkedRep) {
      toast.error(
        ar
          ? "يجب ربط حساب الكاشير بمندوب أولاً من شاشة المستخدمين والصلاحيات."
          : "Cashier account must be linked to a representative first."
      );
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/erp-sales/pos/shifts", {
        name: shiftForm.name.trim(),
        shiftDate: shiftForm.shiftDate,
        startTime: shiftForm.startTime,
        endTime: shiftForm.endTime,
        openingCash: Number(shiftForm.openingCash || 0),
      });
      toast.success(ar ? "تم فتح الوردية بنجاح" : "Shift opened successfully");
      setShiftForm((p) => ({ ...p, openingCash: "" }));
      setShowOpenModal(false);
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر فتح الوردية.", "Failed to open shift."));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCloseShift = async (e) => {
    e.preventDefault();
    if (!closingShift) return;
    setSubmitting(true);
    try {
      await api.post(`/erp-sales/pos/shifts/${closingShift.id || closingShift._id}/close`, {
        closingCash: Number(closingCash || 0),
      });
      toast.success(
        ar ? "تم إغلاق الوردية ولا يمكن إعادة فتحها" : "Shift closed and cannot be reopened"
      );
      setClosingShift(null);
      setClosingCash("0");
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر إغلاق الوردية.", "Failed to close shift."));
    } finally {
      setSubmitting(false);
    }
  };

  const reports = useMemo(
    () =>
      shifts.map((shift) => {
        const sid = shift.id || shift._id;
        const shiftDocs = documents.filter((doc) => String(doc.shiftId || "") === String(sid));
        const sales = shiftDocs
          .filter((doc) => doc.documentType !== "CREDIT_NOTE")
          .reduce((sum, doc) => sum + Number(doc.grandTotal || 0), 0);
        const returns = shiftDocs
          .filter((doc) => doc.documentType === "CREDIT_NOTE")
          .reduce((sum, doc) => sum + Number(doc.grandTotal || 0), 0);
        return { shift, sales, returns, net: sales - returns, invoices: shiftDocs };
      }),
    [shifts, documents]
  );

  return (
    <div className="page-container" dir={ar ? "rtl" : "ltr"}>
      <div
        className="page-heading"
        style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12, alignItems: "center" }}
      >
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "نقاط البيع · إدارة الورديات" : "POS · SHIFTS"}
          </span>
          <h1>{ar ? "نقاط البيع والورديات (POS)" : "POS & Shifts"}</h1>
          <p>
            {ar
              ? "إدارة الورديات بأوقات العمل، عهدة الكاشير، وتقارير المبيعات والمرتجعات لكل وردية."
              : "Manage shifts with working hours, opening cash custody, and shift sales reports."}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className="primary-btn"
            disabled={!canOpenShift}
            onClick={() => setShowOpenModal(true)}
            title={
              !isCashier
                ? ar ? "متاح ليوزر الكاشير فقط" : "Cashier only"
                : !isLinkedRep
                  ? ar ? "يجب ربط الكاشير بمندوب أولاً" : "Link representative first"
                  : ""
            }
          >
            <AppIcon name="fa-solid fa-plus" size={15} />
            <span>{ar ? "إضافة وردية" : "Add Shift"}</span>
          </button>
          <button
            type="button"
            className={tab === "pos" ? "primary-btn" : "pagination-btn"}
            onClick={() => setTab("pos")}
          >
            {ar ? "الورديات (POS)" : "Shifts (POS)"}
          </button>
          <button
            type="button"
            className={tab === "reports" ? "primary-btn" : "pagination-btn"}
            onClick={() => setTab("reports")}
          >
            {ar ? "تقارير الورديات" : "Shift Reports"}
          </button>
        </div>
      </div>

      {/* Role / Representative Notice Banner */}
      {!canOpenShift && (
        <div
          role="note"
          style={{
            marginBottom: 16,
            padding: "12px 16px",
            borderRadius: 10,
            border: "1px solid #fde68a",
            background: "#fffbeb",
            color: "#92400e",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <AppIcon name="fa-solid fa-triangle-exclamation" size={15} />{" "}
          {!isCashier
            ? ar
              ? "ملاحظة: يوزر الكاشير فقط هو القادر على فتح وردية جديدة (POS). حسابك الحالي للعرض والتقارير فقط."
              : "Note: Only a cashier user can open a POS shift. Your current account is read-only here."
            : ar
              ? "تنبيه: يجب ربط حساب الكاشير بمندوب أولاً من شاشة المستخدمين والصلاحيات لتتمكن من فتح وردية."
              : "Warning: Your cashier account must be linked to a representative before opening a shift."}
        </div>
      )}

      {/* Date Filter */}
      <div
        className="panel"
        style={{
          display: "flex",
          gap: 12,
          flexWrap: "wrap",
          alignItems: "end",
          marginBottom: 16,
          padding: 14,
        }}
      >
        <div className="customer-form-group" style={{ margin: 0 }}>
          <label>{ar ? "من تاريخ" : "From Date"}</label>
          <input type="date" className="form-input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div className="customer-form-group" style={{ margin: 0 }}>
          <label>{ar ? "إلى تاريخ" : "To Date"}</label>
          <input type="date" className="form-input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
      </div>

      {tab === "pos" ? (
        <>
          {/* Modal for Opening a New Shift */}
          {showOpenModal && (
            <div
              className="modal-overlay"
              onClick={() => !submitting && setShowOpenModal(false)}
            >
              <form
                onSubmit={openShift}
                className="modal-card"
                onClick={(e) => e.stopPropagation()}
                style={{ maxWidth: 560, width: "100%" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <h3 style={{ margin: 0, fontSize: 17 }}>
                    {ar ? "فتح وردية جديدة (POS)" : "Open New Shift (POS)"}
                  </h3>
                  <button
                    type="button"
                    className="pagination-btn"
                    onClick={() => setShowOpenModal(false)}
                    aria-label={ar ? "إغلاق" : "Close"}
                  >
                    <AppIcon name="fa-solid fa-xmark" size={15} />
                  </button>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                    gap: 12,
                  }}
                >
                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "اسم الوردية *" : "Shift Name *"}</label>
                    <input
                      className="form-input"
                      required
                      value={shiftForm.name}
                      onChange={(e) => setShiftForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder={ar ? "مثال: وردية الصباح" : "e.g. Morning Shift"}
                    />
                  </div>

                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "تاريخ الوردية *" : "Shift Date *"}</label>
                    <input
                      type="date"
                      className="form-input"
                      required
                      value={shiftForm.shiftDate}
                      onChange={(e) => setShiftForm((p) => ({ ...p, shiftDate: e.target.value }))}
                    />
                  </div>

                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "وقت البداية *" : "Start Time *"}</label>
                    <input
                      type="time"
                      className="form-input"
                      required
                      value={shiftForm.startTime}
                      onChange={(e) => setShiftForm((p) => ({ ...p, startTime: e.target.value }))}
                    />
                  </div>

                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "وقت النهاية *" : "End Time *"}</label>
                    <input
                      type="time"
                      className="form-input"
                      required
                      value={shiftForm.endTime}
                      onChange={(e) => setShiftForm((p) => ({ ...p, endTime: e.target.value }))}
                    />
                  </div>

                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "عهدة الكاشير (الافتتاحي)" : "Opening Cash"}</label>
                    <input
                      type="number"
                      className="form-input"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={shiftForm.openingCash}
                      onChange={(e) => setShiftForm((p) => ({ ...p, openingCash: e.target.value }))}
                    />
                  </div>

                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "الكاشير" : "Cashier"}</label>
                    <input className="form-input" value={user?.name || ""} disabled />
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => setShowOpenModal(false)}
                    disabled={submitting}
                  >
                    {ar ? "إلغاء" : "Cancel"}
                  </button>
                  <button type="submit" className="primary-btn" disabled={submitting}>
                    <AppIcon name="fa-solid fa-check" size={15} />
                    <span>{submitting ? (ar ? "جاري الفتح..." : "Opening...") : ar ? "فتح الوردية" : "Open Shift"}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Inline Close Shift Confirmation */}
          {closingShift && (
            <form
              onSubmit={confirmCloseShift}
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
                alignItems: "center",
                padding: 14,
                marginBottom: 14,
                borderRadius: 10,
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
              }}
            >
              <strong style={{ fontSize: 13 }}>
                {ar
                  ? `إغلاق وردية "${closingShift.name}" — أدخل نقد الخزينة عند الإغلاق:`
                  : `Close "${closingShift.name}" — enter closing cash:`}
              </strong>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                className="form-input"
                style={{ maxWidth: 160, background: "#fff" }}
                value={closingCash}
                onChange={(e) => setClosingCash(e.target.value)}
              />
              <button type="submit" className="primary-btn" disabled={submitting}>
                {ar ? "تأكيد الإغلاق" : "Confirm Close"}
              </button>
              <button
                type="button"
                className="pagination-btn"
                onClick={() => setClosingShift(null)}
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
            </form>
          )}

          <div className="table-wrapper panel">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ar ? "الوردية" : "Shift"}</th>
                  <th>{ar ? "التاريخ" : "Date"}</th>
                  <th>{ar ? "أوقات العمل" : "Working Hours"}</th>
                  <th>{ar ? "الكاشير" : "Cashier"}</th>
                  <th>{ar ? "العهدة" : "Opening Cash"}</th>
                  <th>{ar ? "الحالة" : "Status"}</th>
                  <th>{ar ? "إجراء" : "Action"}</th>
                </tr>
              </thead>
              <tbody>
                {shifts.length > 0 ? (
                  shifts.map((shift, idx) => {
                    const sid = shift.id || shift._id || `sh-${idx}`;
                    const isOwner = String(shift.cashierId?._id || shift.cashierId) === String(user?.id || user?._id);
                    return (
                      <tr key={sid}>
                        <td><strong>{shift.name}</strong></td>
                        <td>{shift.shiftDate}</td>
                        <td style={{ direction: "ltr" }}>
                          {shift.startTime || shift.endTime
                            ? `${shift.startTime || "—"} – ${shift.endTime || "—"}`
                            : "—"}
                        </td>
                        <td>{shift.cashierName}</td>
                        <td>{formatLocalizedMoney(shift.openingCash, ar, { minDecimals: 2 })}</td>
                        <td>
                          <span className={`status-badge ${shift.status === "OPEN" ? "status-paid" : "status-pending"}`}>
                            {shift.status === "OPEN" ? (ar ? "مفتوحة" : "Open") : ar ? "مغلقة" : "Closed"}
                          </span>
                        </td>
                        <td>
                          {shift.status === "OPEN" && isOwner ? (
                            <button
                              type="button"
                              className="secondary-btn"
                              onClick={() => {
                                setClosingShift(shift);
                                setClosingCash(String(shift.openingCash || 0));
                              }}
                            >
                              {ar ? "إغلاق الوردية" : "Close Shift"}
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} style={{ textAlign: "center", padding: 28, color: "#64748b" }}>
                      {ar ? "لا توجد ورديات مسجلة بعد." : "No shifts recorded yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="table-wrapper panel">
          <table className="data-table">
            <thead>
              <tr>
                <th>{ar ? "الوردية" : "Shift"}</th>
                <th>{ar ? "أوقات العمل" : "Hours"}</th>
                <th>{ar ? "الكاشير" : "Cashier"}</th>
                <th>{ar ? "المبيعات" : "Sales"}</th>
                <th>{ar ? "المرتجعات" : "Returns"}</th>
                <th>{ar ? "الصافي" : "Net"}</th>
                <th>{ar ? "تفاصيل الفواتير" : "Invoice Details"}</th>
              </tr>
            </thead>
            <tbody>
              {reports.map(({ shift, sales, returns, net, invoices }, idx) => (
                <tr key={shift.id || shift._id || `rep-${idx}`}>
                  <td><strong>{shift.name}</strong></td>
                  <td style={{ direction: "ltr" }}>
                    {shift.startTime || shift.endTime ? `${shift.startTime || "—"} – ${shift.endTime || "—"}` : "—"}
                  </td>
                  <td>{shift.cashierName}</td>
                  <td>{formatLocalizedMoney(sales, ar, { minDecimals: 2 })}</td>
                  <td>{formatLocalizedMoney(returns, ar, { minDecimals: 2 })}</td>
                  <td><strong>{formatLocalizedMoney(net, ar, { minDecimals: 2 })}</strong></td>
                  <td>
                    {invoices.length > 0
                      ? invoices.map((doc) => (
                          <div key={doc.id || doc._id}>
                            {doc.invoiceNumber} · {Number(doc.grandTotal || 0).toFixed(2)}
                          </div>
                        ))
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
