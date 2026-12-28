import AppIcon from "../components/AppIcon";
import { useCallback, useMemo, useState } from "react";
import Pagination from "../components/Pagination";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { useEscapeKey } from "../hooks/useEscapeKey";

const PAGE_SIZE = 10;

const INITIAL_FORM = {
  name: "",
  category: "Electronics",
  itemType: "stock",
  price: "",
  stock: "",
  imageUrl: "",
};

export default function Products() {
  const { language } = useLanguage();
  const { user } = useAuth();
  const { products, createProduct, updateProduct, deleteProduct } = useData();
  const { showToast, confirm } = useToast();
  const ar = language === "ar";
  const canDelete = user?.role === "admin" || user?.role === "manager";

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState(INITIAL_FORM);

  const categories = useMemo(
    () => ({
      Electronics: ar ? "إلكترونيات" : "Electronics",
      Accessories: ar ? "إكسسوارات" : "Accessories",
    }),
    [ar]
  );

  const { totalStock, totalValue, lowStock } = useMemo(() => {
    let stockSum = 0;
    let valueSum = 0;
    let lowCount = 0;

    for (const product of products) {
      const stock = Number(product.stock || 0);
      const price = Number(product.price || 0);
      stockSum += stock;
      valueSum += price * stock;
      if (stock <= 5) lowCount += 1;
    }

    return { totalStock: stockSum, totalValue: valueSum, lowStock: lowCount };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !query || String(product.name || "").toLowerCase().includes(query);

      const matchesCategory =
        categoryFilter === "All" || product.category === categoryFilter;

      return matchesSearch && matchesCategory;
    });
  }, [products, search, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = useMemo(
    () => filteredProducts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredProducts, safePage]
  );

  function openAddModal() {
    setEditingProduct(null);
    setFormData(INITIAL_FORM);
    setShowModal(true);
  }

  function openEditModal(product) {
    setEditingProduct(product);
    setFormData({
      name: product.name || "",
      category: product.category || "Electronics",
      itemType: product.itemType || "stock",
      price: String(product.price ?? ""),
      stock: String(product.stock ?? 0),
      imageUrl: product.imageUrl || "",
    });
    setShowModal(true);
  }

  const closeModal = useCallback(() => {
    setShowModal(false);
    setEditingProduct(null);
    setFormData(INITIAL_FORM);
  }, []);

  useEscapeKey(showModal, closeModal);

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((current) => ({ ...current, [name]: value }));
  }

  function handleImageFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast(ar ? "يرجى اختيار ملف صورة صالح." : "Please select a valid image file.", "error");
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
        setFormData((current) => ({ ...current, imageUrl: dataUrl }));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  }

  async function handleDelete(product) {
    const confirmed = await confirm({
      title: ar ? "حذف المنتج" : "Delete Product",
      message: ar
        ? `هل أنت متأكد من حذف المنتج "${product.name}"؟ لا يمكن التراجع عن هذا الإجراء.`
        : `Are you sure you want to delete "${product.name}"? This action cannot be undone.`,
      confirmText: ar ? "حذف المنتج" : "Delete",
      cancelText: ar ? "إلغاء" : "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteProduct(product.id);
      showToast(ar ? "تم حذف المنتج بنجاح" : "Product deleted successfully", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حذف المنتج.", "Failed to delete product."), "error");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const name = formData.name.trim();
    const price = Number(formData.price);
    const stock = Number(formData.stock);

    if (
      !name ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      showToast(
        ar
          ? "تأكد من إدخال اسم وسعر وكمية صحيحة."
          : "Please enter a valid name, price, and stock quantity.",
        "error"
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name,
        category: formData.category,
        itemType: formData.itemType,
        price,
        stock,
        imageUrl: String(formData.imageUrl || "").trim(),
      };
      if (editingProduct) {
        await updateProduct(editingProduct.id, payload);
        showToast(ar ? "تم تحديث المنتج بنجاح" : "Product updated successfully", "success");
      } else {
        await createProduct(payload);
        showToast(ar ? "تم إضافة المنتج بنجاح" : "Product added successfully", "success");
      }
      closeModal();
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حفظ المنتج.", "Failed to save product."), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="products-page">
      <div className="products-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المخزون" : "INVENTORY MANAGEMENT"}
          </span>

          <h1 className="products-title">{ar ? "المنتجات" : "Products"}</h1>

          <p>
            {ar
              ? "إدارة المنتجات ومتابعة المخزون من مكان واحد."
              : "Manage your products and monitor inventory in one place."}
          </p>
        </div>

        <button type="button" className="add-product-btn" onClick={openAddModal}>
          <AppIcon name="fa-solid fa-plus" size={15} />
          {ar ? "إضافة منتج جديد" : "Add New Product"}
        </button>
      </div>

      <div className="products-stats">
        <div className="product-stat-card">
          <div className="product-stat-icon blue"><AppIcon name="fa-solid fa-box-open" size={15} /></div>
          <div>
            <span>{ar ? "إجمالي المنتجات" : "Total Products"}</span>
            <h2>{products.length}</h2>
            <small>{ar ? "منتجات مسجلة" : "Registered products"}</small>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon purple"><AppIcon name="fa-solid fa-cubes" size={15} /></div>
          <div>
            <span>{ar ? "إجمالي المخزون" : "Total Stock"}</span>
            <h2>{totalStock}</h2>
            <small>{ar ? "وحدة في المخزون" : "Units in inventory"}</small>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon green"><AppIcon name="fa-solid fa-coins" size={15} /></div>
          <div>
            <span>{ar ? "قيمة المخزون" : "Inventory Value"}</span>
            <h2>{totalValue.toLocaleString()} <small>EGP</small></h2>
            <small>{ar ? "إجمالي قيمة الكميات" : "Total value of stock"}</small>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon orange"><AppIcon name="fa-solid fa-triangle-exclamation" size={15} /></div>
          <div>
            <span>{ar ? "مخزون منخفض" : "Low Stock"}</span>
            <h2>{lowStock}</h2>
            <small>{ar ? "تحتاج إلى متابعة" : "Need attention"}</small>
          </div>
        </div>
      </div>

      <div className="products-table-container">
        <div className="products-table-header">
          <div>
            <h2>{ar ? "قائمة المنتجات" : "Products List"}</h2>
            <p>
              {ar
                ? `لديك ${products.length} منتج مسجل`
                : `You have ${products.length} registered products`}
            </p>
          </div>

          <div className="products-controls">
            <div className="products-search">
              <AppIcon name="fa-solid fa-magnifying-glass" size={15} />
              <input
                type="text"
                placeholder={ar ? "ابحث عن منتج..." : "Search products..."}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label={ar ? "تصفية حسب التصنيف" : "Filter by category"}
            >
              <option value="All">{ar ? "كل التصنيفات" : "All Categories"}</option>
              <option value="Electronics">{categories.Electronics}</option>
              <option value="Accessories">{categories.Accessories}</option>
            </select>
          </div>
        </div>

        <div className="transactions-table-wrap">
          <table className="products-table">
            <thead>
              <tr>
                <th>{ar ? "المنتج" : "Product"}</th>
                <th>{ar ? "التصنيف" : "Category"}</th>
                <th>{ar ? "السعر" : "Price"}</th>
                <th>{ar ? "المخزون" : "Stock"}</th>
                <th>{ar ? "الحالة" : "Status"}</th>
                <th>{ar ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>

            <tbody>
              {paginatedProducts.length > 0 ? (
                paginatedProducts.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <div className="product-name-cell">
                        <div className="product-avatar" style={{ overflow: "hidden" }}>
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }}
                            />
                          ) : (
                            <AppIcon name="fa-solid fa-box" size={15} />
                          )}
                        </div>
                        <div>
                          <strong>{product.name}</strong>
                          <small>#{String(product.id).slice(-6)}</small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="product-category">
                        {categories[product.category] || product.category}
                      </span>
                    </td>

                    <td className="product-price">
                      {Number(product.price).toLocaleString()} EGP
                    </td>

                    <td>
                      <strong>{product.stock}</strong>
                      <small className="product-stock-unit">
                        {ar ? " وحدة" : " units"}
                      </small>
                    </td>

                    <td>
                      <span
                        className={`product-stock-status ${
                          Number(product.stock) <= 5 ? "low" : "available"
                        }`}
                      >
                        {Number(product.stock) <= 5
                          ? ar ? "مخزون منخفض" : "Low Stock"
                          : ar ? "متوفر" : "In Stock"}
                      </span>
                    </td>

                    <td>
                      <div className="table-actions-row">
                        <button
                          type="button"
                          className="table-action-btn"
                          onClick={() => openEditModal(product)}
                        >
                          <AppIcon name="fa-solid fa-pen-to-square" size={15} />
                          {ar ? "تعديل" : "Edit"}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            className="table-action-btn danger"
                            onClick={() => handleDelete(product)}
                            aria-label={ar ? "حذف" : "Delete"}
                          >
                            <AppIcon name="fa-solid fa-trash" size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="products-empty">
                    <span><AppIcon name="fa-solid fa-magnifying-glass" size={15} /></span>
                    <strong>{ar ? "لا توجد منتجات" : "No products found"}</strong>
                    <small>
                      {ar
                        ? "أضف منتجاً جديداً أو جرّب تغيير كلمة البحث."
                        : "Add a new product or try changing your search."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="products-table-footer table-footer-split">
          <span>
            {ar
              ? `عرض ${paginatedProducts.length} من ${filteredProducts.length} منتج`
              : `Showing ${paginatedProducts.length} of ${filteredProducts.length} products`}
          </span>
          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
            isArabic={ar}
          />
        </div>
      </div>

      {showModal && (
        <div
          className="product-modal-overlay"
          onClick={closeModal}
          role="dialog"
          aria-modal="true"
          aria-label={
            editingProduct
              ? ar ? "تعديل المنتج" : "Edit Product"
              : ar ? "إضافة منتج جديد" : "Add New Product"
          }
        >
          <div className="product-modal" onClick={(e) => e.stopPropagation()}>
            <div className="product-modal-header">
              <div>
                <h2>
                  {editingProduct
                    ? ar ? "تعديل المنتج" : "Edit Product"
                    : ar ? "إضافة منتج جديد" : "Add New Product"}
                </h2>
                <p>
                  {editingProduct
                    ? ar
                      ? "عدّل بيانات المنتج والكمية المطلوبة."
                      : "Update product details and stock quantity."
                    : ar
                      ? "أدخل بيانات المنتج لإضافته إلى المخزون."
                      : "Enter product details to add it to inventory."}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                className="product-modal-close"
                aria-label={ar ? "إغلاق" : "Close"}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="product-form-group">
                <label>{ar ? "اسم المنتج" : "Product Name"}</label>
                <input
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder={ar ? "أدخل اسم المنتج" : "Enter product name"}
                  maxLength={120}
                  required
                />
              </div>

              <div className="product-form-group">
                <label>{ar ? "التصنيف" : "Category"}</label>
                <select
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                >
                  <option value="Electronics">{categories.Electronics}</option>
                  <option value="Accessories">{categories.Accessories}</option>
                </select>
              </div>

              <div className="product-form-group">
                <label>{ar ? "نوع الصنف" : "Item Type"}</label>
                <select name="itemType" value={formData.itemType} onChange={handleChange}>
                  <option value="stock">{ar ? "صنف مخزني" : "Stock item"}</option>
                  <option value="service">{ar ? "صنف خدمي" : "Service item"}</option>
                </select>
              </div>

              <div className="product-form-row">
                <div className="product-form-group">
                  <label>{ar ? "السعر (EGP)" : "Price (EGP)"}</label>
                  <input
                    type="number"
                    name="price"
                    value={formData.price}
                    onChange={handleChange}
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    required
                  />
                </div>

                <div className="product-form-group">
                  <label>{ar ? "الكمية" : "Stock Quantity"}</label>
                  <input
                    type="number"
                    name="stock"
                    value={formData.stock}
                    onChange={handleChange}
                    min="0"
                    step="1"
                    placeholder="0"
                    required
                  />
                </div>
              </div>

              <div className="product-form-group">
                <label>{ar ? "صورة الصنف (اختياري)" : "Product Image (Optional)"}</label>
                <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                  {formData.imageUrl && (
                    <img
                      src={formData.imageUrl}
                      alt={formData.name || "Preview"}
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
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileChange}
                      style={{ fontSize: "0.82rem" }}
                    />
                    <input
                      type="url"
                      name="imageUrl"
                      value={formData.imageUrl}
                      onChange={handleChange}
                      placeholder={ar ? "أو الصق رابط الصورة (URL)..." : "Or paste image URL..."}
                    />
                  </div>
                  {formData.imageUrl && (
                    <button
                      type="button"
                      className="product-cancel-btn"
                      onClick={() => setFormData((c) => ({ ...c, imageUrl: "" }))}
                      style={{ padding: "6px 10px", fontSize: "0.8rem" }}
                    >
                      {ar ? "حذف الصورة" : "Remove"}
                    </button>
                  )}
                </div>
              </div>

              <div className="product-modal-actions">
                <button
                  type="button"
                  className="product-cancel-btn"
                  onClick={closeModal}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>

                <button type="submit" className="add-product-btn" disabled={submitting}>
                  {submitting
                    ? ar ? "جاري الحفظ..." : "Saving..."
                    : editingProduct
                      ? ar ? "حفظ التعديلات" : "Save Changes"
                      : ar ? "حفظ المنتج" : "Save Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
