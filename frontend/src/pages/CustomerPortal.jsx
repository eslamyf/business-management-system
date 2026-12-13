import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import API from "../api/axios";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import ExportMenu from "../components/ExportMenu";
import PrintPreviewModal from "../components/PrintPreviewModal";
import { formatDisplayDate, formatLocalizedMoney } from "../utils/formatters";
import { getLocalizedError } from "../utils/errorMessages";

const VALID_TABS = ["overview", "shop", "invoices", "returns", "profile"];

export default function CustomerPortal() {
  const { user, updateProfile } = useAuth();
  const { language } = useLanguage();
  const toast = useToast();
  const ar = language === "ar";

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab = VALID_TABS.includes(requestedTab) ? requestedTab : "overview";

  const setActiveTab = useCallback(
    (tab) => {
      setSearchParams({ tab }, { replace: true });
    },
    [setSearchParams]
  );

  const [portalData, setPortalData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Catalog & Cart state
  const [catalogSearch, setCatalogSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [cart, setCart] = useState([]);
  const [orderNotes, setOrderNotes] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Invoices & Statement filters
  const [invoiceSubView, setInvoiceSubView] = useState("invoices");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [printPreview, setPrintPreview] = useState(null);

  // Return request form
  const [returnForm, setReturnForm] = useState({
    saleId: "",
    quantity: 1,
    reason: "",
  });
  const [submittingReturn, setSubmittingReturn] = useState(false);

  // Profile form
  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    address: user?.address || "",
    currentPassword: "",
    newPassword: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const money = useCallback((val) => formatLocalizedMoney(val, ar), [ar]);
  const formatDate = useCallback((val) => formatDisplayDate(val, ar), [ar]);

  const applyPortalPayload = useCallback(
    (data) => {
      setPortalData(data);
      setDeliveryAddress((prev) => prev || data?.customer?.address || user?.address || "");
      setProfileForm((prev) => ({
        ...prev,
        name: data?.customer?.name || user?.name || "",
        phone: data?.customer?.phone || user?.phone || "",
        address: data?.customer?.address || user?.address || "",
      }));
    },
    [user?.address, user?.name, user?.phone]
  );

  const loadPortal = useCallback(async () => {
    setError("");
    try {
      const { data } = await API.get("/customer-portal/overview");
      applyPortalPayload(data);
    } catch (err) {
      setError(getLocalizedError(err, ar, "تعذر تحميل بيانات بوابة العميل.", "Failed to load portal data."));
    } finally {
      setLoading(false);
    }
  }, [applyPortalPayload, ar]);

  useEffect(() => {
    let active = true;
    API.get("/customer-portal/overview")
      .then(({ data }) => {
        if (active) {
          applyPortalPayload(data);
          setError("");
        }
      })
      .catch((err) => {
        if (active) {
          setError(getLocalizedError(err, ar, "تعذر تحميل بيانات بوابة العميل.", "Failed to load portal data."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyPortalPayload, ar]);

  const products = useMemo(() => portalData?.products || [], [portalData]);
  const invoices = useMemo(() => portalData?.invoices || [], [portalData]);
  const returns = useMemo(() => portalData?.returns || [], [portalData]);
  const statement = useMemo(() => portalData?.statement || [], [portalData]);
  const summary = portalData?.summary || {
    totalInvoiced: 0,
    totalPaid: 0,
    totalReturns: 0,
    pendingBalance: 0,
    ordersCount: 0,
    returnsCount: 0,
    creditLimit: 0,
  };

  const categories = useMemo(() => {
    const set = new Set();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return ["ALL", ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== "ALL" && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.category || "").toLowerCase().includes(q) ||
        String(p.sku || "").toLowerCase().includes(q)
      );
    });
  }, [products, catalogSearch, selectedCategory]);

  const addToCart = useCallback(
    (product) => {
      if (!product.available) return;
      setCart((prev) => {
        const idx = prev.findIndex((item) => item.productId === product.id);
        if (idx >= 0) {
          const current = prev[idx];
          if (current.quantity >= product.maxOrderQty) {
            toast.info(
              ar
                ? `وصلت للحد الأقصى المتاح من (${product.name})`
                : `Maximum available quantity reached for ${product.name}`
            );
            return prev;
          }
          const copy = [...prev];
          copy[idx] = { ...current, quantity: current.quantity + 1 };
          return copy;
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            price: product.price,
            unitNameAr: product.unitNameAr,
            maxOrderQty: product.maxOrderQty,
            quantity: 1,
          },
        ];
      });
    },
    [ar, toast]
  );

  const updateCartQty = useCallback((productId, nextQty) => {
    setCart((prev) => {
      if (nextQty <= 0) {
        return prev.filter((item) => item.productId !== productId);
      }
      return prev.map((item) =>
        item.productId === productId
          ? { ...item, quantity: Math.min(item.maxOrderQty, Math.max(1, nextQty)) }
          : item
      );
    });
  }, []);

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (cart.length === 0) {
      toast.error(ar ? "أضف صنفاً واحداً على الأقل للسلة أولاً" : "Please add at least one item to your cart");
      return;
    }
    setSubmittingOrder(true);
    try {
      await API.post("/customer-portal/orders", {
        items: cart.map((c) => ({ productId: c.productId, quantity: c.quantity })),
        deliveryAddress,
        notes: orderNotes,
      });
      toast.success(ar ? "تم إرسال طلبك بنجاح وجاري تجهيزه!" : "Your order has been submitted successfully!");
      setCart([]);
      setOrderNotes("");
      await loadPortal();
      setActiveTab("invoices");
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر إرسال الطلب.", "Failed to place order."));
    } finally {
      setSubmittingOrder(false);
    }
  };

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (statusFilter !== "ALL" && inv.status !== statusFilter) return false;
      if (dateFrom && String(inv.date || "") < dateFrom) return false;
      if (dateTo && String(inv.date || "") > dateTo) return false;
      return true;
    });
  }, [invoices, statusFilter, dateFrom, dateTo]);

  const filteredStatement = useMemo(() => {
    return statement.filter((row) => {
      if (dateFrom && String(row.date || "") < dateFrom) return false;
      if (dateTo && String(row.date || "") > dateTo) return false;
      return true;
    });
  }, [statement, dateFrom, dateTo]);

  const exportInvoiceRows = useMemo(() => {
    if (invoiceSubView === "statement") {
      return filteredStatement.map((row) => ({
        [ar ? "التاريخ" : "Date"]: row.date,
        [ar ? "المرجع" : "Reference"]: row.reference,
        [ar ? "البيان" : "Description"]: ar ? row.descriptionAr : row.descriptionEn,
        [ar ? "مدين (فاتورة)" : "Debit"]: row.debit,
        [ar ? "دائن (سداد/مرتجع)" : "Credit"]: row.credit,
        [ar ? "الرصيد التراكمي" : "Running Balance"]: row.runningBalance,
      }));
    }
    return filteredInvoices.map((inv) => ({
      [ar ? "رقم الفاتورة" : "Invoice #"]: inv.invoiceNumber,
      [ar ? "التاريخ" : "Date"]: inv.date,
      [ar ? "الصنف / البيان" : "Item"]: inv.description,
      [ar ? "الكمية" : "Quantity"]: inv.quantity,
      [ar ? "سعر الوحدة" : "Unit Price"]: inv.unitPrice,
      [ar ? "الإجمالي" : "Total"]: inv.amount,
      [ar ? "الحالة" : "Status"]: inv.status === "Paid" ? (ar ? "نقدي / مسددة" : "Paid") : (ar ? "آجلة / مستحقة" : "Pending"),
    }));
  }, [ar, filteredInvoices, filteredStatement, invoiceSubView]);

  const returnableInvoices = useMemo(
    () => invoices.filter((inv) => inv.returnableQty > 0),
    [invoices]
  );

  const selectedReturnInvoice = useMemo(
    () => returnableInvoices.find((inv) => inv.id === returnForm.saleId) || null,
    [returnableInvoices, returnForm.saleId]
  );

  const handleOpenReturnForInvoice = (invoice) => {
    setReturnForm({
      saleId: invoice.id,
      quantity: 1,
      reason: "",
    });
    setActiveTab("returns");
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    if (!returnForm.saleId) {
      toast.error(ar ? "اختر الفاتورة المطلوب عمل مرتجع عليها" : "Please select an invoice");
      return;
    }
    setSubmittingReturn(true);
    try {
      await API.post("/customer-portal/returns", {
        saleId: returnForm.saleId,
        quantity: Number(returnForm.quantity),
        reason: returnForm.reason,
      });
      toast.success(ar ? "تم تسجيل طلب المرتجع وتحديث حسابك بنجاح" : "Return submitted successfully");
      setReturnForm({ saleId: "", quantity: 1, reason: "" });
      await loadPortal();
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر تسجيل المرتجع.", "Failed to submit return."));
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handlePrintInvoice = useCallback(
    (inv) => {
      setPrintPreview({
        kind: "sale",
        titleAr: "فاتورة مبيعات عميل",
        titleEn: "Customer Sales Invoice",
        number: inv.invoiceNumber,
        date: inv.date,
        statusLabel:
          inv.status === "Paid"
            ? ar
              ? "نقدي / مسددة"
              : "Paid"
            : ar
              ? "آجلة / مستحقة"
              : "Pending",
        partyLabelAr: "اسم العميل",
        partyLabelEn: "Customer",
        partyName: portalData?.customer?.name || user?.name || "",
        partyMeta: portalData?.customer?.phone || portalData?.customer?.email || "",
        columns: [
          { key: "item", labelAr: "الصنف / البيان", labelEn: "Item / Description" },
          { key: "qty", labelAr: "الكمية", labelEn: "Qty" },
          { key: "unitPrice", labelAr: "سعر الوحدة", labelEn: "Unit Price" },
          { key: "total", labelAr: "الإجمالي", labelEn: "Total" },
        ],
        rows: [
          {
            item: inv.description || inv.productName,
            qty: inv.quantity,
            unitPrice: money(inv.unitPrice),
            total: money(inv.amount),
          },
        ],
        totalAmount: inv.amount,
      });
    },
    [ar, money, portalData?.customer?.email, portalData?.customer?.name, portalData?.customer?.phone, user?.name]
  );

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const payload = {
        name: profileForm.name.trim(),
        phone: profileForm.phone.trim(),
        address: profileForm.address.trim(),
      };
      if (profileForm.newPassword) {
        payload.currentPassword = profileForm.currentPassword;
        payload.newPassword = profileForm.newPassword;
      }
      await updateProfile(payload);
      setProfileForm((p) => ({ ...p, currentPassword: "", newPassword: "" }));
      toast.success(ar ? "تم حفظ بياناتك بنجاح" : "Your profile has been updated");
      await loadPortal();
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر تحديث البيانات.", "Failed to update profile."));
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading) {
    return (
      <div className="fullpage-loader" role="status">
        <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
        <span>{ar ? "جاري تحميل لوحة العميل..." : "Loading your portal..."}</span>
      </div>
    );
  }

  const availableProductsCount = products.filter((p) => p.available).length;

  return (
    <div className="dashboard-page" dir={ar ? "rtl" : "ltr"}>
      {/* Customer Welcome Header */}
      <div className="erp-dashboard-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "بوابة العميل الخاصة" : "CUSTOMER SELF-SERVICE PORTAL"}
          </span>
          <h1>
            {ar
              ? `أهلاً بك، ${portalData?.customer?.name || user?.name || "عميلنا العزيز"}`
              : `Welcome, ${portalData?.customer?.name || user?.name || "Valued Customer"}`}
          </h1>
          <p>
            {ar
              ? `تابع فواتيرك وكشف حسابك واطلب أصناف جديدة مباشرة من ${portalData?.store?.companyName || "ميزان"}.`
              : `Track your orders, account statement, returns, and place new orders directly with ${portalData?.store?.companyNameEn || "Mizan"}.`}
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className="primary-btn"
            onClick={() => setActiveTab("shop")}
          >
            <i className="fa-solid fa-cart-plus" aria-hidden="true" />
            <span>
              {ar ? "طلب أوردر جديد" : "New Order"}
              {cart.length > 0 ? ` (${cart.length})` : ""}
            </span>
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              setActiveTab("invoices");
              setInvoiceSubView("statement");
            }}
          >
            <i className="fa-solid fa-file-invoice-dollar" aria-hidden="true" />
            <span>{ar ? "كشف حسابي" : "My Statement"}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="api-error-banner" role="alert" style={{ marginBottom: 16 }}>
          <div>
            <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button type="button" className="pagination-btn" onClick={loadPortal}>
            {ar ? "إعادة المحاولة" : "Retry"}
          </button>
        </div>
      )}

      {/* Portal Quick Navigation Tabs */}
      <div
        className="tabs-bar"
        style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "20px" }}
      >
        {[
          { id: "overview", icon: "fa-gauge-high", label: ar ? "ملخص حسابي" : "My Dashboard" },
          {
            id: "shop",
            icon: "fa-store",
            label: ar
              ? `تصفح الأصناف والطلب (${availableProductsCount})`
              : `Shop & Order (${availableProductsCount})`,
          },
          {
            id: "invoices",
            icon: "fa-file-invoice",
            label: ar ? `فواتيري وكشف الحساب (${invoices.length})` : `Invoices & Statement (${invoices.length})`,
          },
          {
            id: "returns",
            icon: "fa-rotate-left",
            label: ar ? `مرتجعاتي (${returns.length})` : `My Returns (${returns.length})`,
          },
          { id: "profile", icon: "fa-user-shield", label: ar ? "بياناتي والأمان" : "Profile & Security" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={activeTab === t.id ? "primary-btn" : "secondary-btn"}
            onClick={() => setActiveTab(t.id)}
          >
            <i className={`fa-solid ${t.icon}`} aria-hidden="true" />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW (Customer-Only KPIs & Recent Orders) */}
      {activeTab === "overview" && (
        <>
          <section className="erp-kpi-section" aria-label={ar ? "ملخص حساب العميل" : "Customer KPIs"}>
            <div className="erp-kpi-grid">
              <button
                type="button"
                className="erp-kpi-tile featured"
                onClick={() => setActiveTab("invoices")}
              >
                <div className="erp-kpi-icon">
                  <i className="fa-solid fa-bag-shopping" aria-hidden="true" />
                </div>
                <div className="erp-kpi-meta">
                  <span className="erp-kpi-label">{ar ? "إجمالي مشترياتي" : "My Total Orders"}</span>
                  <strong className="erp-kpi-value">{money(summary.totalInvoiced)}</strong>
                </div>
              </button>

              <button
                type="button"
                className="erp-kpi-tile"
                onClick={() => setActiveTab("invoices")}
              >
                <div className="erp-kpi-icon">
                  <i className="fa-solid fa-circle-check" aria-hidden="true" />
                </div>
                <div className="erp-kpi-meta">
                  <span className="erp-kpi-label">{ar ? "إجمالي المسدد" : "Total Paid"}</span>
                  <strong className="erp-kpi-value">{money(summary.totalPaid)}</strong>
                </div>
              </button>

              <button
                type="button"
                className="erp-kpi-tile"
                onClick={() => {
                  setActiveTab("invoices");
                  setStatusFilter("Pending");
                }}
              >
                <div className="erp-kpi-icon">
                  <i className="fa-solid fa-clock" aria-hidden="true" />
                </div>
                <div className="erp-kpi-meta">
                  <span className="erp-kpi-label">{ar ? "الرصيد المستحق عليّ" : "Pending Balance"}</span>
                  <strong className="erp-kpi-value">{money(summary.pendingBalance)}</strong>
                </div>
              </button>

              <button
                type="button"
                className="erp-kpi-tile"
                onClick={() => setActiveTab("invoices")}
              >
                <div className="erp-kpi-icon">
                  <i className="fa-solid fa-receipt" aria-hidden="true" />
                </div>
                <div className="erp-kpi-meta">
                  <span className="erp-kpi-label">{ar ? "عدد فواتيري" : "Invoices Count"}</span>
                  <strong className="erp-kpi-value">{summary.ordersCount}</strong>
                </div>
              </button>

              <button
                type="button"
                className="erp-kpi-tile"
                onClick={() => setActiveTab("returns")}
              >
                <div className="erp-kpi-icon">
                  <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                </div>
                <div className="erp-kpi-meta">
                  <span className="erp-kpi-label">{ar ? "إجمالي مرتجعاتي" : "My Returns"}</span>
                  <strong className="erp-kpi-value">{money(summary.totalReturns)}</strong>
                </div>
              </button>

              <button
                type="button"
                className="erp-kpi-tile"
                onClick={() => setActiveTab("shop")}
              >
                <div className="erp-kpi-icon">
                  <i className="fa-solid fa-boxes-stacked" aria-hidden="true" />
                </div>
                <div className="erp-kpi-meta">
                  <span className="erp-kpi-label">{ar ? "أصناف متاحة للطلب" : "Available Items"}</span>
                  <strong className="erp-kpi-value">{availableProductsCount}</strong>
                </div>
              </button>
            </div>
          </section>

          <div className="dashboard-bottom-grid" style={{ marginTop: "20px" }}>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3>{ar ? "أحدث طلباتي وفواتيري" : "My Latest Orders & Invoices"}</h3>
                  <p>{ar ? "آخر الفواتير المسجلة على حسابك الشخصي فقط" : "Recent invoices on your account"}</p>
                </div>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setActiveTab("invoices")}
                >
                  {ar ? "عرض الكل" : "View All"}
                </button>
              </div>

              <div className="transactions-table-wrap">
                <table className="transactions-table">
                  <thead>
                    <tr>
                      <th>{ar ? "رقم الفاتورة" : "Invoice #"}</th>
                      <th>{ar ? "الصنف / البيان" : "Item"}</th>
                      <th>{ar ? "التاريخ" : "Date"}</th>
                      <th>{ar ? "الإجمالي" : "Amount"}</th>
                      <th>{ar ? "الحالة" : "Status"}</th>
                      <th>{ar ? "إجراء" : "Action"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ textAlign: "center", padding: "28px" }}>
                          {ar
                            ? "لا توجد فواتير على حسابك حتى الآن. يمكنك البدء بطلب أوردر جديد!"
                            : "No orders on your account yet. Place your first order from the catalog!"}
                        </td>
                      </tr>
                    ) : (
                      invoices.slice(0, 6).map((inv) => (
                        <tr key={inv.id}>
                          <td>
                            <strong>{inv.invoiceNumber}</strong>
                          </td>
                          <td>{inv.description}</td>
                          <td>{formatDate(inv.date)}</td>
                          <td>
                            <strong>{money(inv.amount)}</strong>
                          </td>
                          <td>
                            <span
                              className={`status-badge ${
                                inv.status === "Paid" ? "status-paid" : "status-pending"
                              }`}
                            >
                              {inv.status === "Paid"
                                ? ar
                                  ? "نقدي / مسددة"
                                  : "Paid"
                                : ar
                                  ? "آجلة / قيد التحصيل"
                                  : "Pending"}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                              <button
                                type="button"
                                className="pagination-btn"
                                onClick={() => handlePrintInvoice(inv)}
                                title={ar ? "معاينة وطباعة" : "Print"}
                              >
                                <i className="fa-solid fa-print" aria-hidden="true" />
                              </button>
                              {inv.returnableQty > 0 && (
                                <button
                                  type="button"
                                  className="pagination-btn"
                                  onClick={() => handleOpenReturnForInvoice(inv)}
                                  title={ar ? "طلب مرتجع" : "Request Return"}
                                >
                                  <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3>{ar ? "بطاقة حسابي" : "My Account Card"}</h3>
                  <p>{ar ? "بيانات التسجيل والرصيد الحالي" : "Account summary & contact details"}</p>
                </div>
                <span className="status-badge status-paid">
                  {ar ? "عميل نشط" : "Active Customer"}
                </span>
              </div>

              <div className="inventory-item">
                <div className="inventory-info">
                  <strong>{ar ? "البريد الإلكتروني" : "Email"}</strong>
                  <span>{portalData?.customer?.email || user?.email}</span>
                </div>
              </div>

              <div className="inventory-item">
                <div className="inventory-info">
                  <strong>{ar ? "رقم الهاتف" : "Phone"}</strong>
                  <span>{portalData?.customer?.phone || (ar ? "غير مسجل — أضفه من بياناتي" : "Not set")}</span>
                </div>
              </div>

              <div className="inventory-item">
                <div className="inventory-info">
                  <strong>{ar ? "عنوان التوصيل" : "Delivery Address"}</strong>
                  <span>{portalData?.customer?.address || (ar ? "غير مسجل — أضفه من بياناتي" : "Not set")}</span>
                </div>
              </div>

              <div className="inventory-item">
                <div className="inventory-info">
                  <strong>{ar ? "صافي الرصيد المستحق" : "Net Due Balance"}</strong>
                  <span>{ar ? "إجمالي الفواتير ناقص المسدد والمرتجعات" : "Invoices - Paid - Returns"}</span>
                </div>
                <strong className={summary.pendingBalance > 0 ? "amount-negative" : "amount-positive"}>
                  {money(summary.pendingBalance)}
                </strong>
              </div>

              <div style={{ marginTop: "14px", display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => setActiveTab("shop")}
                >
                  <i className="fa-solid fa-store" aria-hidden="true" />
                  <span>{ar ? "تصفح المتجر" : "Browse Catalog"}</span>
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setActiveTab("profile")}
                >
                  <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                  <span>{ar ? "تعديل بياناتي" : "Edit My Info"}</span>
                </button>
              </div>
            </section>
          </div>
        </>
      )}

      {/* TAB 2: CATALOG & PLACE NEW ORDER */}
      {activeTab === "shop" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: "20px",
            alignItems: "start",
          }}
        >
          <section className="panel" style={{ gridColumn: "span 2" }}>
            <div className="panel-heading" style={{ flexWrap: "wrap", gap: "12px" }}>
              <div>
                <h3>{ar ? "كتالوج الأصناف والخدمات المتاحة" : "Available Products & Services"}</h3>
                <p>{ar ? "اختر الأصناف والكميات المطلوبة لإرسال طلب شراء مباشر" : "Select items to build your order"}</p>
              </div>
              <input
                type="search"
                className="form-input"
                style={{ maxWidth: "280px" }}
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder={ar ? "ابحث باسم الصنف أو القسم..." : "Search item or category..."}
              />
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={selectedCategory === cat ? "primary-btn" : "secondary-btn"}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat === "ALL" ? (ar ? "كل الأقسام" : "All Categories") : cat}
                </button>
              ))}
            </div>

            {filteredProducts.length === 0 ? (
              <div className="dashboard-empty">
                {ar ? "لا توجد أصناف مطابقة للبحث حالياً." : "No matching items found."}
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
                  gap: "14px",
                }}
              >
                {filteredProducts.map((prod) => {
                  const inCart = cart.find((c) => c.productId === prod.id);
                  return (
                    <div
                      key={prod.id}
                      className="card"
                      style={{
                        padding: "16px",
                        border: "1px solid #e2e8f0",
                        borderRadius: "14px",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        gap: "12px",
                        background: "#fff",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "8px",
                            marginBottom: "8px",
                          }}
                        >
                          <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
                            {prod.category}
                          </span>
                          <span
                            className={`status-badge ${
                              prod.available ? "status-paid" : "status-pending"
                            }`}
                          >
                            {prod.stockStatus === "SERVICE"
                              ? ar
                                ? "خدمة متاحة"
                                : "Service"
                              : prod.stockStatus === "IN_STOCK"
                                ? ar
                                  ? "متوفر"
                                  : "In Stock"
                                : prod.stockStatus === "LIMITED"
                                  ? ar
                                    ? "كمية محدودة"
                                    : "Limited"
                                  : ar
                                    ? "غير متوفر"
                                    : "Out of Stock"}
                          </span>
                        </div>

                        <h4 style={{ margin: "0 0 6px", fontSize: "16px", fontWeight: 700 }}>
                          {prod.name}
                        </h4>
                        <div style={{ fontSize: "18px", fontWeight: 800, color: "#0f766e" }}>
                          {money(prod.price)}
                          <span style={{ fontSize: "12px", fontWeight: 500, color: "#64748b" }}>
                            {" "}
                            / {prod.unitNameAr || (ar ? "وحدة" : "unit")}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className={inCart ? "secondary-btn" : "primary-btn"}
                        disabled={!prod.available}
                        onClick={() => addToCart(prod)}
                        style={{ width: "100%", justifyContent: "center" }}
                      >
                        <i className="fa-solid fa-cart-plus" aria-hidden="true" />
                        <span>
                          {!prod.available
                            ? ar
                              ? "غير متوفر حالياً"
                              : "Unavailable"
                            : inCart
                              ? ar
                                ? `في السلة (${inCart.quantity}) — زيادة +1`
                                : `In Cart (${inCart.quantity}) +1`
                              : ar
                                ? "أضف إلى الطلب"
                                : "Add to Order"}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Order Cart Panel */}
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3>{ar ? "سلة طلبك الحالي" : "Your Order Cart"}</h3>
                <p>
                  {cart.length === 0
                    ? ar
                      ? "لم تختر أصنافاً بعد"
                      : "Your cart is empty"
                    : ar
                      ? `${cart.length} أصناف مختارة`
                      : `${cart.length} items selected`}
                </p>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  className="pagination-btn"
                  onClick={() => setCart([])}
                >
                  {ar ? "إفراغ" : "Clear"}
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="dashboard-empty" style={{ padding: "24px 12px" }}>
                {ar
                  ? "اضغط على «أضف إلى الطلب» بجوار أي صنف لإضافته هنا."
                  : "Click 'Add to Order' on any item to begin."}
              </div>
            ) : (
              <form onSubmit={handlePlaceOrder} style={{ display: "grid", gap: "14px" }}>
                <div style={{ display: "grid", gap: "10px" }}>
                  {cart.map((item) => (
                    <div
                      key={item.productId}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 12px",
                        background: "#f8fafc",
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                      }}
                    >
                      <div>
                        <strong style={{ display: "block", fontSize: "14px" }}>{item.name}</strong>
                        <small style={{ color: "#64748b" }}>
                          {money(item.price)} × {item.quantity} ={" "}
                          <strong>{money(item.price * item.quantity)}</strong>
                        </small>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <button
                          type="button"
                          className="pagination-btn"
                          onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                        >
                          -
                        </button>
                        <strong style={{ minWidth: "24px", textAlign: "center" }}>
                          {item.quantity}
                        </strong>
                        <button
                          type="button"
                          className="pagination-btn"
                          onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="customer-form-group">
                  <label>{ar ? "عنوان الاستلام / التوصيل" : "Delivery Address"}</label>
                  <input
                    type="text"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder={ar ? "أدخل العنوان بالتفصيل..." : "Enter delivery address..."}
                  />
                </div>

                <div className="customer-form-group">
                  <label>{ar ? "ملاحظات على الطلب (اختياري)" : "Order Notes (Optional)"}</label>
                  <input
                    type="text"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder={ar ? "مثال: الاتصال قبل التوصيل..." : "e.g., Call before delivery..."}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "12px 14px",
                    background: "#ecfdf5",
                    borderRadius: "10px",
                    fontWeight: 800,
                  }}
                >
                  <span>{ar ? "إجمالي الطلب:" : "Order Total:"}</span>
                  <span style={{ fontSize: "18px", color: "#0f766e" }}>{money(cartTotal)}</span>
                </div>

                <button
                  type="submit"
                  className="primary-btn"
                  disabled={submittingOrder}
                  style={{ width: "100%", justifyContent: "center" }}
                >
                  <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                  <span>
                    {submittingOrder
                      ? ar
                        ? "جاري إرسال الطلب..."
                        : "Submitting..."
                      : ar
                        ? "تأكيد وإرسال الطلب الآن"
                        : "Confirm & Place Order"}
                  </span>
                </button>
              </form>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: INVOICES & ACCOUNT STATEMENT */}
      {activeTab === "invoices" && (
        <section className="panel">
          <div className="panel-heading" style={{ flexWrap: "wrap", gap: "12px" }}>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className={invoiceSubView === "invoices" ? "primary-btn" : "secondary-btn"}
                onClick={() => setInvoiceSubView("invoices")}
              >
                <i className="fa-solid fa-file-invoice" aria-hidden="true" />
                <span>{ar ? "فواتيري وطلباتي" : "My Invoices"}</span>
              </button>
              <button
                type="button"
                className={invoiceSubView === "statement" ? "primary-btn" : "secondary-btn"}
                onClick={() => setInvoiceSubView("statement")}
              >
                <i className="fa-solid fa-book-open" aria-hidden="true" />
                <span>{ar ? "كشف الحساب التفصيلي" : "Account Statement"}</span>
              </button>
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
              {invoiceSubView === "invoices" && (
                <select
                  className="form-input"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">{ar ? "كل الحالات" : "All Statuses"}</option>
                  <option value="Paid">{ar ? "نقدي / مسددة" : "Paid"}</option>
                  <option value="Pending">{ar ? "آجلة / مستحقة" : "Pending"}</option>
                </select>
              )}
              <input
                type="date"
                className="form-input"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                title={ar ? "من تاريخ" : "From date"}
              />
              <input
                type="date"
                className="form-input"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                title={ar ? "إلى تاريخ" : "To date"}
              />
              <ExportMenu
                rows={exportInvoiceRows}
                fileName={invoiceSubView === "statement" ? "Customer-Statement" : "Customer-Invoices"}
                title={
                  invoiceSubView === "statement"
                    ? ar
                      ? "كشف حساب العميل"
                      : "Customer Account Statement"
                    : ar
                      ? "سجل فواتير العميل"
                      : "Customer Invoices"
                }
              />
            </div>
          </div>

          {invoiceSubView === "invoices" ? (
            <div className="transactions-table-wrap">
              <table className="transactions-table">
                <thead>
                  <tr>
                    <th>{ar ? "رقم الفاتورة" : "Invoice #"}</th>
                    <th>{ar ? "التاريخ" : "Date"}</th>
                    <th>{ar ? "الصنف / البيان" : "Item / Details"}</th>
                    <th>{ar ? "الكمية" : "Qty"}</th>
                    <th>{ar ? "سعر الوحدة" : "Unit Price"}</th>
                    <th>{ar ? "الإجمالي" : "Total"}</th>
                    <th>{ar ? "الحالة" : "Status"}</th>
                    <th>{ar ? "إجراءات" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan="8" style={{ textAlign: "center", padding: "24px" }}>
                        {ar ? "لا توجد فواتير مطابقة للفلتر الحالي." : "No matching invoices."}
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr key={inv.id}>
                        <td>
                          <strong>{inv.invoiceNumber}</strong>
                        </td>
                        <td>{formatDate(inv.date)}</td>
                        <td>{inv.description}</td>
                        <td>{inv.quantity}</td>
                        <td>{money(inv.unitPrice)}</td>
                        <td>
                          <strong>{money(inv.amount)}</strong>
                        </td>
                        <td>
                          <span
                            className={`status-badge ${
                              inv.status === "Paid" ? "status-paid" : "status-pending"
                            }`}
                          >
                            {inv.status === "Paid"
                              ? ar
                                ? "نقدي / مسددة"
                                : "Paid"
                              : ar
                                ? "آجلة / مستحقة"
                                : "Pending"}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button
                              type="button"
                              className="pagination-btn"
                              onClick={() => handlePrintInvoice(inv)}
                            >
                              <i className="fa-solid fa-print" aria-hidden="true" />
                              <span>{ar ? "طباعة" : "Print"}</span>
                            </button>
                            {inv.returnableQty > 0 && (
                              <button
                                type="button"
                                className="pagination-btn"
                                onClick={() => handleOpenReturnForInvoice(inv)}
                              >
                                <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                                <span>{ar ? "مرتجع" : "Return"}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="transactions-table-wrap">
              <table className="transactions-table">
                <thead>
                  <tr>
                    <th>{ar ? "التاريخ" : "Date"}</th>
                    <th>{ar ? "المرجع" : "Ref"}</th>
                    <th>{ar ? "البيان" : "Description"}</th>
                    <th>{ar ? "مدين (فاتورة)" : "Debit"}</th>
                    <th>{ar ? "دائن (سداد / مرتجع)" : "Credit"}</th>
                    <th>{ar ? "الرصيد التراكمي" : "Running Balance"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStatement.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: "center", padding: "24px" }}>
                        {ar ? "لا توجد حركات مسجلة في كشف الحساب بعد." : "No statement entries yet."}
                      </td>
                    </tr>
                  ) : (
                    filteredStatement.map((row) => (
                      <tr key={row.id}>
                        <td>{formatDate(row.date)}</td>
                        <td>
                          <strong>{row.reference}</strong>
                        </td>
                        <td>{ar ? row.descriptionAr : row.descriptionEn}</td>
                        <td className={row.debit > 0 ? "amount-negative" : ""}>
                          {row.debit > 0 ? money(row.debit) : "—"}
                        </td>
                        <td className={row.credit > 0 ? "amount-positive" : ""}>
                          {row.credit > 0 ? money(row.credit) : "—"}
                        </td>
                        <td>
                          <strong>{money(row.runningBalance)}</strong>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: MY RETURNS & SUBMIT RETURN REQUEST */}
      {activeTab === "returns" && (
        <div className="dashboard-bottom-grid">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3>{ar ? "تسجيل طلب مرتجع على فاتورتي" : "Submit Return Request"}</h3>
                <p>{ar ? "يظهر هنا فواتيرك القابلة للإرجاع فقط" : "Select one of your eligible invoices"}</p>
              </div>
            </div>

            {returnableInvoices.length === 0 ? (
              <div className="dashboard-empty">
                {ar
                  ? "لا توجد فواتير متاحة للإرجاع حالياً."
                  : "No eligible invoices available for return."}
              </div>
            ) : (
              <form onSubmit={handleSubmitReturn} className="settings-form">
                <div className="customer-form-group">
                  <label>{ar ? "اختر الفاتورة" : "Select Invoice"}</label>
                  <select
                    value={returnForm.saleId}
                    onChange={(e) =>
                      setReturnForm((p) => ({
                        ...p,
                        saleId: e.target.value,
                        quantity: 1,
                      }))
                    }
                    required
                  >
                    <option value="">{ar ? "— اختر الفاتورة —" : "— Select Invoice —"}</option>
                    {returnableInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} · {inv.productName} ({ar ? "المتاح للإرجاع:" : "Returnable:"}{" "}
                        {inv.returnableQty})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="customer-form-group">
                  <label>
                    {ar ? "الكمية المرتجعة" : "Return Quantity"}
                    {selectedReturnInvoice
                      ? ` (${ar ? "الحد الأقصى" : "Max"}: ${selectedReturnInvoice.returnableQty})`
                      : ""}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={selectedReturnInvoice ? selectedReturnInvoice.returnableQty : 999}
                    value={returnForm.quantity}
                    onChange={(e) => setReturnForm((p) => ({ ...p, quantity: e.target.value }))}
                    required
                  />
                </div>

                <div className="customer-form-group">
                  <label>{ar ? "سبب الإرجاع" : "Return Reason"}</label>
                  <input
                    type="text"
                    value={returnForm.reason}
                    onChange={(e) => setReturnForm((p) => ({ ...p, reason: e.target.value }))}
                    placeholder={ar ? "مثال: وجود عيب أو تغيير المقاس/النوع..." : "Reason for return..."}
                    required
                  />
                </div>

                <button type="submit" className="primary-btn" disabled={submittingReturn}>
                  <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                  <span>
                    {submittingReturn
                      ? ar
                        ? "جاري الإرسال..."
                        : "Submitting..."
                      : ar
                        ? "تأكيد طلب المرتجع"
                        : "Submit Return"}
                  </span>
                </button>
              </form>
            )}
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3>{ar ? "سجل مرتجعاتي السابقة" : "My Returns History"}</h3>
                <p>{ar ? "جميع المرتجعات المسجلة على فواتيرك" : "All returns recorded on your account"}</p>
              </div>
            </div>

            <div className="transactions-table-wrap">
              <table className="transactions-table">
                <thead>
                  <tr>
                    <th>{ar ? "الفاتورة" : "Invoice"}</th>
                    <th>{ar ? "الصنف" : "Item"}</th>
                    <th>{ar ? "الكمية" : "Qty"}</th>
                    <th>{ar ? "القيمة" : "Amount"}</th>
                    <th>{ar ? "التاريخ" : "Date"}</th>
                  </tr>
                </thead>
                <tbody>
                  {returns.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: "center", padding: "24px" }}>
                        {ar ? "لا توجد مرتجعات سابقة." : "No returns recorded."}
                      </td>
                    </tr>
                  ) : (
                    returns.map((ret) => (
                      <tr key={ret.id}>
                        <td>
                          <strong>{ret.invoiceNumber}</strong>
                        </td>
                        <td>
                          {ret.productName}
                          {ret.reason && <div className="tx-subtext">{ret.reason}</div>}
                        </td>
                        <td>{ret.quantity}</td>
                        <td className="amount-positive">{money(ret.amount)}</td>
                        <td>{formatDate(ret.date)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: CUSTOMER PERSONAL PROFILE & PASSWORD */}
      {activeTab === "profile" && (
        <section className="panel" style={{ maxWidth: "680px" }}>
          <div className="panel-heading">
            <div>
              <h3>{ar ? "بياناتي الشخصية والأمان" : "Personal Profile & Security"}</h3>
              <p>
                {ar
                  ? "تحديث اسمك ورقم هاتفك وعنوان التوصيل وكلمة المرور الخاصة بك."
                  : "Update your personal contact details, delivery address, and password."}
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSave} className="settings-form">
            <div className="customer-form-group">
              <label>{ar ? "الاسم بالكامل" : "Full Name"}</label>
              <input
                type="text"
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </div>

            <div className="product-form-row">
              <div className="customer-form-group">
                <label>{ar ? "رقم الهاتف / الموبايل" : "Phone Number"}</label>
                <input
                  type="tel"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="010xxxxxxxx"
                />
              </div>

              <div className="customer-form-group">
                <label>{ar ? "البريد الإلكتروني" : "Email Address"}</label>
                <input type="email" value={portalData?.customer?.email || user?.email || ""} disabled />
              </div>
            </div>

            <div className="customer-form-group">
              <label>{ar ? "عنوان التوصيل الافتراضي" : "Default Delivery Address"}</label>
              <input
                type="text"
                value={profileForm.address}
                onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
                placeholder={ar ? "المدينة، الشارع، رقم العقار..." : "City, street, building..."}
              />
            </div>

            <hr style={{ border: "none", borderTop: "1px solid #e2e8f0", margin: "8px 0" }} />

            <div className="product-form-row">
              <div className="customer-form-group">
                <label>{ar ? "كلمة المرور الحالية (عند التغيير فقط)" : "Current Password (to change)"}</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={profileForm.currentPassword}
                  onChange={(e) => setProfileForm((p) => ({ ...p, currentPassword: e.target.value }))}
                />
              </div>

              <div className="customer-form-group">
                <label>{ar ? "كلمة المرور الجديدة" : "New Password"}</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  value={profileForm.newPassword}
                  onChange={(e) => setProfileForm((p) => ({ ...p, newPassword: e.target.value }))}
                />
              </div>
            </div>

            <button type="submit" className="primary-btn" disabled={savingProfile}>
              <i className="fa-solid fa-floppy-disk" aria-hidden="true" />
              <span>
                {savingProfile
                  ? ar
                    ? "جاري الحفظ..."
                    : "Saving..."
                  : ar
                    ? "حفظ بياناتي"
                    : "Save My Profile"}
              </span>
            </button>
          </form>
        </section>
      )}

      {printPreview && (
        <PrintPreviewModal
          documentData={printPreview}
          onClose={() => setPrintPreview(null)}
        />
      )}
    </div>
  );
}
