import { useMemo, useState } from "react";
import AppIcon from "../components/AppIcon";
import ExportMenu from "../components/ExportMenu";
import { useData } from "../context/dataContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";

const EMPTY_FORM = {
  name: "",
  itemType: "stock",
  category: "عام",
  sku: "",
  barcode: "",
  unitCode: "EA",
  unitNameAr: "قطعة",
  price: "",
  purchasePrice: "",
  stock: "0",
  minStock: "5",
  taxable: true,
  vatRate: "14",
  etaCodeType: "EGS",
  etaItemCode: "",
  imageUrl: "",
};

const UNIT_OPTIONS = [
  { code: "EA", ar: "قطعة", en: "Piece (EA)" },
  { code: "KG", ar: "كيلوجرام", en: "Kilogram (KG)" },
  { code: "LTR", ar: "لتر", en: "Liter (LTR)" },
  { code: "BX", ar: "صندوق / كرتونة", en: "Box (BX)" },
  { code: "SRV", ar: "خدمة", en: "Service (SRV)" },
];

export default function ItemsCatalog() {
  const { language } = useLanguage();
  const ar = language === "ar";
  const { products = [], addProduct, updateProduct, deleteProduct } = useData();
  const toast = useToast();

  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const normalizedItems = useMemo(
    () => (Array.isArray(products) ? products : []),
    [products]
  );

  const counts = useMemo(() => {
    let stock = 0;
    let service = 0;
    let taxable = 0;
    for (const item of normalizedItems) {
      if ((item.itemType || "stock") === "service") service += 1;
      else stock += 1;
      if (item.taxable !== false) taxable += 1;
    }
    return { total: normalizedItems.length, stock, service, taxable };
  }, [normalizedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedItems.filter((item) => {
      const kind = item.itemType || "stock";
      if (typeFilter !== "all" && kind !== typeFilter) return false;
      if (!q) return true;
      return (
        String(item.name || "").toLowerCase().includes(q) ||
        String(item.sku || "").toLowerCase().includes(q) ||
        String(item.barcode || "").toLowerCase().includes(q) ||
        String(item.category || "").toLowerCase().includes(q) ||
        String(item.etaItemCode || "").toLowerCase().includes(q)
      );
    });
  }, [normalizedItems, typeFilter, search]);

  const exportRows = useMemo(
    () =>
      filteredItems.map((i) => ({
        [ar ? "اسم الصنف" : "Name"]: i.name,
        [ar ? "النوع" : "Type"]:
          (i.itemType || "stock") === "service"
            ? ar ? "خدمي" : "Service"
            : ar ? "مخزيني" : "Inventory",
        [ar ? "التصنيف" : "Category"]: i.category || "—",
        SKU: i.sku || "—",
        [ar ? "الباركود" : "Barcode"]: i.barcode || "—",
        [ar ? "الوحدة" : "Unit"]: i.unitNameAr || i.unitCode || "EA",
        [ar ? "سعر البيع" : "Sale Price"]: Number(i.price || 0),
        [ar ? "سعر الشراء" : "Cost Price"]: Number(i.purchasePrice || 0),
        [ar ? "الرصيد" : "Stock"]:
          (i.itemType || "stock") === "service" ? "—" : Number(i.stock || 0),
        [ar ? "ض.ق.م %" : "VAT %"]: i.taxable === false ? 0 : Number(i.vatRate ?? 14),
        [ar ? "كود ETA" : "ETA Code"]: i.etaItemCode || "—",
      })),
    [filteredItems, ar]
  );

  function openAddModal(defaultType = "stock") {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      itemType: defaultType,
      unitCode: defaultType === "service" ? "SRV" : "EA",
      unitNameAr: defaultType === "service" ? "خدمة" : "قطعة",
    });
    setShowModal(true);
  }

  function openEditModal(item) {
    setEditingId(item.id || item._id);
    setForm({
      name: item.name || "",
      itemType: item.itemType || "stock",
      category: item.category || "عام",
      sku: item.sku || "",
      barcode: item.barcode || "",
      unitCode: item.unitCode || "EA",
      unitNameAr: item.unitNameAr || "قطعة",
      price: String(item.price ?? ""),
      purchasePrice: String(item.purchasePrice ?? ""),
      stock: String(item.stock ?? 0),
      minStock: String(item.minStock ?? 5),
      taxable: item.taxable !== false,
      vatRate: String(item.vatRate ?? 14),
      etaCodeType: item.etaCodeType || "EGS",
      etaItemCode: item.etaItemCode || "",
      imageUrl: item.imageUrl || "",
    });
    setShowModal(true);
  }

  function handleUnitChange(code) {
    const found = UNIT_OPTIONS.find((u) => u.code === code);
    setForm((p) => ({
      ...p,
      unitCode: code,
      unitNameAr: found ? found.ar : p.unitNameAr,
    }));
  }

  function handleImageFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(ar ? "يرجى اختيار ملف صورة صالح." : "Please select a valid image file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 360;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        setForm((p) => ({ ...p, imageUrl: dataUrl }));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const isService = form.itemType === "service";
    if (!form.name.trim()) {
      toast.error(ar ? "يرجى إدخال اسم الصنف." : "Please enter item name.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      itemType: form.itemType,
      category: form.category.trim() || "عام",
      sku: form.sku.trim(),
      barcode: form.barcode.trim(),
      unitCode: form.unitCode,
      unitNameAr: form.unitNameAr.trim() || "قطعة",
      price: Number(form.price || 0),
      purchasePrice: Number(form.purchasePrice || 0),
      stock: isService ? 0 : Math.max(0, Number(form.stock || 0)),
      minStock: isService ? 0 : Math.max(0, Number(form.minStock || 0)),
      taxable: Boolean(form.taxable),
      vatRate: form.taxable ? Number(form.vatRate || 0) : 0,
      etaCodeType: form.etaCodeType,
      etaItemCode: form.etaItemCode.trim(),
      imageUrl: String(form.imageUrl || "").trim(),
    };

    setSubmitting(true);
    try {
      if (editingId) {
        await updateProduct(editingId, payload);
        toast.success(ar ? "تم تحديث بيانات الصنف بنجاح" : "Item updated successfully");
      } else {
        await addProduct(payload);
        toast.success(ar ? "تمت إضافة الصنف بنجاح" : "Item added successfully");
      }
      setShowModal(false);
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر حفظ بيانات الصنف.", "Failed to save item."));
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await deleteProduct(deleteTarget.id || deleteTarget._id);
      toast.success(ar ? "تم حذف الصنف بنجاح" : "Item deleted");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر حذف الصنف.", "Failed to delete item."));
    }
  }

  const isServiceForm = form.itemType === "service";

  return (
    <div className="page-container">
      <div
        className="page-heading"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}
      >
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المخزون · دليل الأصناف" : "INVENTORY · ITEMS MASTER"}
          </span>
          <h1>{ar ? "بيانات الأصناف (خدمي / مخزيني)" : "Items Master (Stock & Services)"}</h1>
          <p>
            {ar
              ? "إدارة شاملة للأصناف المخزينية والخدمية، الباركود، الوحدات، الأسعار، الضرائب وأكواد ETA."
              : "Manage inventory and service items, barcodes, units, pricing, VAT, and ETA codes."}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <ExportMenu
            rows={exportRows}
            fileName="Mizan-Items-Catalog"
            title={ar ? "دليل بيانات الأصناف" : "Items Catalog"}
          />
          <button
            type="button"
            className="secondary-btn"
            onClick={() => openAddModal("service")}
          >
            <AppIcon name="fa-solid fa-plus" size={14} />
            <span>{ar ? "صنف خدمي جديد" : "New Service Item"}</span>
          </button>
          <button
            type="button"
            className="primary-btn"
            onClick={() => openAddModal("stock")}
          >
            <AppIcon name="fa-solid fa-plus" size={14} />
            <span>{ar ? "صنف مخزيني جديد" : "New Stock Item"}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon blue">
            <AppIcon name="fa-solid fa-boxes-stacked" size={16} />
          </div>
          <div>
            <span>{ar ? "إجمالي الأصناف" : "Total Items"}</span>
            <h2>{counts.total}</h2>
          </div>
        </div>
        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon green">
            <AppIcon name="fa-solid fa-box" size={16} />
          </div>
          <div>
            <span>{ar ? "أصناف مخزينية" : "Stock Items"}</span>
            <h2>{counts.stock}</h2>
          </div>
        </div>
        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon blue">
            <AppIcon name="fa-solid fa-briefcase" size={16} />
          </div>
          <div>
            <span>{ar ? "أصناف خدمية" : "Service Items"}</span>
            <h2>{counts.service}</h2>
          </div>
        </div>
        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon green">
            <AppIcon name="fa-solid fa-percent" size={16} />
          </div>
          <div>
            <span>{ar ? "خاضعة للضريبة" : "Taxable"}</span>
            <h2>{counts.taxable}</h2>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div
        className="panel"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 16,
          padding: 14,
        }}
      >
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[
            { id: "all", label: ar ? `الكل (${counts.total})` : `All (${counts.total})` },
            { id: "stock", label: ar ? `أصناف مخزينية (${counts.stock})` : `Stock (${counts.stock})` },
            { id: "service", label: ar ? `أصناف خدمية (${counts.service})` : `Services (${counts.service})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={typeFilter === t.id ? "primary-btn" : "pagination-btn"}
              onClick={() => setTypeFilter(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          className="form-input"
          style={{ maxWidth: 300 }}
          placeholder={ar ? "ابحث بالاسم، SKU، الباركود أو كود ETA..." : "Search name, SKU, barcode, ETA..."}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Inline Delete Confirmation */}
      {deleteTarget && (
        <div
          role="alertdialog"
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            padding: 12,
            marginBottom: 14,
            borderRadius: 10,
            background: "#fef2f2",
            border: "1px solid #fecaca",
          }}
        >
          <strong style={{ fontSize: 13, color: "#991b1b" }}>
            {ar
              ? `هل أنت متأكد من حذف الصنف "${deleteTarget.name}"؟`
              : `Delete item "${deleteTarget.name}"?`}
          </strong>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={confirmDelete}
              style={{
                padding: "7px 14px",
                borderRadius: 8,
                border: "none",
                background: "#dc2626",
                color: "#fff",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {ar ? "نعم، احذف" : "Yes, Delete"}
            </button>
            <button type="button" className="pagination-btn" onClick={() => setDeleteTarget(null)}>
              {ar ? "إلغاء" : "Cancel"}
            </button>
          </div>
        </div>
      )}

      {/* Items Table */}
      <div className="panel table-wrapper">
        <table className="data-table">
          <thead>
            <tr>
              <th>{ar ? "الصنف" : "Item"}</th>
              <th>{ar ? "النوع" : "Type"}</th>
              <th>{ar ? "التصنيف" : "Category"}</th>
              <th>{ar ? "SKU / الباركود" : "SKU / Barcode"}</th>
              <th>{ar ? "الوحدة" : "Unit"}</th>
              <th>{ar ? "سعر البيع" : "Sale Price"}</th>
              <th>{ar ? "الرصيد" : "Stock"}</th>
              <th>{ar ? "الضريبة" : "VAT"}</th>
              <th>{ar ? "إجراءات" : "Actions"}</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.length > 0 ? (
              filteredItems.map((item, idx) => {
                const isService = (item.itemType || "stock") === "service";
                return (
                  <tr key={item.id || item._id || `item-${idx}`}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 8,
                            background: "#f1f5f9",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            overflow: "hidden",
                            flexShrink: 0,
                          }}
                        >
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              loading="lazy"
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : (
                            <AppIcon name="fa-solid fa-box" size={14} style={{ color: "#94a3b8" }} />
                          )}
                        </div>
                        <div>
                          <strong>{item.name}</strong>
                          {item.etaItemCode && (
                            <div style={{ fontSize: 11, color: "#64748b" }}>
                              ETA: {item.etaCodeType || "EGS"} / {item.etaItemCode}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`status-badge ${isService ? "status-pending" : "status-paid"}`}
                        style={{
                          background: isService ? "#ede9fe" : "#dcfce7",
                          color: isService ? "#6d28d9" : "#15803d",
                        }}
                      >
                        {isService ? (ar ? "خدمي" : "Service") : ar ? "مخزيني" : "Stock"}
                      </span>
                    </td>
                    <td>{item.category || "—"}</td>
                    <td style={{ direction: "ltr", fontSize: 12 }}>
                      {item.sku || item.barcode ? `${item.sku || "—"} / ${item.barcode || "—"}` : "—"}
                    </td>
                    <td>{item.unitNameAr || item.unitCode || "قطعة"}</td>
                    <td><strong>{formatLocalizedMoney(item.price, ar, { minDecimals: 2 })}</strong></td>
                    <td>{isService ? "—" : Number(item.stock || 0)}</td>
                    <td>{item.taxable === false ? (ar ? "معفى" : "Exempt") : `${item.vatRate ?? 14}%`}</td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="pagination-btn"
                          onClick={() => openEditModal(item)}
                        >
                          <AppIcon name="fa-solid fa-pen-to-square" size={13} />
                          <span>{ar ? "تعديل" : "Edit"}</span>
                        </button>
                        <button
                          type="button"
                          className="pagination-btn"
                          style={{ color: "#dc2626", borderColor: "#fecaca" }}
                          onClick={() => setDeleteTarget(item)}
                        >
                          <AppIcon name="fa-solid fa-trash" size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={9} style={{ textAlign: "center", padding: 32, color: "#64748b" }}>
                  {ar ? "لا توجد أصناف مطابقة للبحث." : "No items match your filter."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Item Modal */}
      {showModal && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 500,
            background: "rgba(15, 23, 42, 0.55)",
            backdropFilter: "blur(3px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <form
            className="modal-card"
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 680,
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              background: "#ffffff",
              borderRadius: 16,
              padding: 24,
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>
                {editingId
                  ? ar ? "تعديل بيانات الصنف" : "Edit Item"
                  : isServiceForm
                    ? ar ? "إضافة صنف خدمي جديد" : "New Service Item"
                    : ar ? "إضافة صنف مخزيني جديد" : "New Stock Item"}
              </h3>
              <button type="button" className="pagination-btn" onClick={() => setShowModal(false)}>
                <AppIcon name="fa-solid fa-xmark" size={15} />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "نوع الصنف *" : "Item Type *"}</label>
                <select
                  className="form-input"
                  value={form.itemType}
                  onChange={(e) => setForm((p) => ({ ...p, itemType: e.target.value }))}
                >
                  <option value="stock">{ar ? "صنف مخزيني (بكمية ورصيد)" : "Inventory (Stock)"}</option>
                  <option value="service">{ar ? "صنف خدمي (بدون مخزون)" : "Service (Non-stock)"}</option>
                </select>
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "اسم الصنف *" : "Item Name *"}</label>
                <input
                  className="form-input"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder={isServiceForm ? (ar ? "مثال: صيانة شهرية" : "e.g. Monthly Support") : ar ? "مثال: شاشة 24 بوصة" : "e.g. 24-inch Monitor"}
                />
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "التصنيف" : "Category"}</label>
                <input
                  className="form-input"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                />
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "وحدة القياس" : "Unit"}</label>
                <select
                  className="form-input"
                  value={form.unitCode}
                  onChange={(e) => handleUnitChange(e.target.value)}
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u.code} value={u.code}>{ar ? u.ar : u.en}</option>
                  ))}
                </select>
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "كود الصنف (SKU)" : "SKU"}</label>
                <input
                  className="form-input"
                  value={form.sku}
                  onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value }))}
                />
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "الباركود" : "Barcode"}</label>
                <input
                  className="form-input"
                  value={form.barcode}
                  onChange={(e) => setForm((p) => ({ ...p, barcode: e.target.value }))}
                />
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "سعر البيع *" : "Sale Price *"}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  className="form-input"
                  value={form.price}
                  onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                />
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "سعر الشراء / التكلفة" : "Purchase Cost"}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input"
                  value={form.purchasePrice}
                  onChange={(e) => setForm((p) => ({ ...p, purchasePrice: e.target.value }))}
                />
              </div>

              {!isServiceForm && (
                <>
                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "الرصيد الحالي" : "Current Stock"}</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className="form-input"
                      value={form.stock}
                      onChange={(e) => setForm((p) => ({ ...p, stock: e.target.value }))}
                    />
                  </div>
                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "حد التنبيه للمخزون" : "Low Stock Alert"}</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className="form-input"
                      value={form.minStock}
                      onChange={(e) => setForm((p) => ({ ...p, minStock: e.target.value }))}
                    />
                  </div>
                </>
              )}

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "نسبة ض.ق.م (%)" : "VAT Rate (%)"}</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  className="form-input"
                  disabled={!form.taxable}
                  value={form.vatRate}
                  onChange={(e) => setForm((p) => ({ ...p, vatRate: e.target.value }))}
                />
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "نوع كود ETA" : "ETA Code Type"}</label>
                <select
                  className="form-input"
                  value={form.etaCodeType}
                  onChange={(e) => setForm((p) => ({ ...p, etaCodeType: e.target.value }))}
                >
                  <option value="EGS">EGS</option>
                  <option value="GS1">GS1</option>
                </select>
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "كود الصنف (ETA)" : "ETA Item Code"}</label>
                <input
                  className="form-input"
                  value={form.etaItemCode}
                  onChange={(e) => setForm((p) => ({ ...p, etaItemCode: e.target.value }))}
                  placeholder="EG-123456789-001"
                />
              </div>
              <div className="customer-form-group" style={{ margin: 0, gridColumn: "1 / -1" }}>
                <label>{ar ? "صورة الصنف (تظهر في الكاشير والمنتجات)" : "Item Image (shown in POS & Products)"}</label>
                <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                  {form.imageUrl && (
                    <img
                      src={form.imageUrl}
                      alt={form.name || "Preview"}
                      style={{
                        width: 56,
                        height: 56,
                        objectFit: "cover",
                        borderRadius: 10,
                        border: "1px solid #cbd5e1",
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <div style={{ flex: 1, minWidth: 180, display: "grid", gap: "6px" }}>
                    <input type="file" accept="image/*" onChange={handleImageFileChange} style={{ fontSize: "0.82rem" }} />
                    <input
                      type="url"
                      value={form.imageUrl}
                      onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                      placeholder={ar ? "أو الصق رابط الصورة (URL)..." : "Or paste image URL..."}
                    />
                  </div>
                  {form.imageUrl && (
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => setForm((p) => ({ ...p, imageUrl: "" }))}
                    >
                      {ar ? "حذف الصورة" : "Remove"}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, marginTop: 12, fontSize: 13, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={form.taxable}
                onChange={(e) => setForm((p) => ({ ...p, taxable: e.target.checked }))}
              />
              <span>{ar ? "خاضع لضريبة القيمة المضافة" : "Subject to VAT"}</span>
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
              <button type="button" className="secondary-btn" onClick={() => setShowModal(false)}>
                {ar ? "إلغاء" : "Cancel"}
              </button>
              <button type="submit" className="primary-btn" disabled={submitting}>
                <AppIcon name="fa-solid fa-floppy-disk" size={15} />
                <span>{submitting ? (ar ? "جاري الحفظ..." : "Saving...") : ar ? "حفظ الصنف" : "Save Item"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
