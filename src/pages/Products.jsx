
import { useState } from "react";
import { useLanguage } from "../LanguageContext";
import { useData } from "../DataContext.jsx";

export default function Products() {
  const { language } = useLanguage();
  const { products, setProducts, setStockMovements } = useData();
  const ar = language === "ar";

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  const [formData, setFormData] = useState({
    name: "",
    category: "Electronics",
    price: "",
    stock: "",
  });

  const categories = {
    Electronics: ar ? "إلكترونيات" : "Electronics",
    Accessories: ar ? "إكسسوارات" : "Accessories",
  };

  const totalStock = products.reduce(
    (sum, p) => sum + Number(p.stock || 0),
    0
  );

  const totalValue = products.reduce(
    (sum, p) => sum + Number(p.price || 0) * Number(p.stock || 0),
    0
  );

  const lowStock = products.filter(
    (p) => Number(p.stock) <= 5
  ).length;

  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesCategory =
      categoryFilter === "All" ||
      product.category === categoryFilter;

    return matchesSearch && matchesCategory;
  });

  function openAddModal() {
    setEditingProduct(null);
    setFormData({
      name: "",
      category: "Electronics",
      price: "",
      stock: "",
    });
    setShowModal(true);
  }

  function openEditModal(product) {
    setEditingProduct(product);
    setFormData({
      name: product.name || "",
      category: product.category || "Electronics",
      price: String(product.price ?? ""),
      stock: String(product.stock ?? 0),
    });
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingProduct(null);
    setFormData({
      name: "",
      category: "Electronics",
      price: "",
      stock: "",
    });
  }

  function handleChange(e) {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  }

  function handleSubmit(e) {
    e.preventDefault();

    const name = formData.name.trim();
    const price = Number(formData.price);
    const newStock = Number(formData.stock);

    if (
      !name ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(newStock) ||
      newStock < 0
    ) {
      alert(
        ar
          ? "تأكد من إدخال اسم وسعر وكمية صحيحة."
          : "Please enter a valid name, price, and stock quantity."
      );
      return;
    }

    if (editingProduct) {
      const productId = editingProduct.id;

      const currentProduct = products.find(
        (product) =>
          String(product.id) === String(productId)
      );

      if (!currentProduct) {
        alert(ar ? "المنتج غير موجود." : "Product not found.");
        return;
      }

      const oldStock = Number(currentProduct.stock || 0);
      const difference = newStock - oldStock;

      const updatedProduct = {
        ...currentProduct,
        name,
        category: formData.category,
        price,
        stock: newStock,
      };

      setProducts((current) =>
        current.map((product) =>
          String(product.id) === String(productId)
            ? updatedProduct
            : product
        )
      );

      if (difference !== 0) {
        const today = new Date().toLocaleDateString("en-CA");
        const adjustmentId = `ADJ-${Date.now()}`;

        setStockMovements((current) => [
          {
            id: adjustmentId,
            productId,
            productName: name,
            type: "ADJUSTMENT",
            quantity: Math.abs(difference),
            stockBefore: oldStock,
            stockAfter: newStock,
            referenceId: adjustmentId,
            referenceType: "ADJUSTMENT",
            date: today,
            description:
              difference > 0
                ? ar
                  ? `تسوية مخزون بالزيادة: إضافة ${difference} وحدة`
                  : `Stock adjustment: ${difference} units added`
                : ar
                  ? `تسوية مخزون بالنقص: خصم ${Math.abs(difference)} وحدة`
                  : `Stock adjustment: ${Math.abs(difference)} units removed`,
          },
          ...current,
        ]);
      }
    } else {
      const newProduct = {
        id: Date.now(),
        name,
        category: formData.category,
        price,
        stock: newStock,
        createdAt: new Date().toISOString(),
      };

      setProducts((current) => [
        newProduct,
        ...current,
      ]);
    }

    closeModal();
  }

  return (
    <div className="products-page">
      <div className="products-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المخزون" : "INVENTORY MANAGEMENT"}
          </span>

          <h1 className="products-title">
            {ar ? "المنتجات" : "Products"}
          </h1>

          <p>
            {ar
              ? "إدارة المنتجات ومتابعة المخزون من مكان واحد."
              : "Manage your products and monitor inventory in one place."}
          </p>
        </div>

        <button className="add-product-btn" onClick={openAddModal}>
          <span>+</span>
          {ar ? "إضافة منتج جديد" : "Add New Product"}
        </button>
      </div>

      <div className="products-stats">
        <div className="product-stat-card">
          <div className="product-stat-icon blue">◈</div>
          <div>
            <span>{ar ? "إجمالي المنتجات" : "Total Products"}</span>
            <h2>{products.length}</h2>
            <small>{ar ? "منتجات مسجلة" : "Registered products"}</small>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon purple">▦</div>
          <div>
            <span>{ar ? "إجمالي المخزون" : "Total Stock"}</span>
            <h2>{totalStock}</h2>
            <small>{ar ? "وحدة في المخزون" : "Units in inventory"}</small>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon green">₪</div>
          <div>
            <span>{ar ? "قيمة المخزون" : "Inventory Value"}</span>
            <h2>{totalValue.toLocaleString()} <small>EGP</small></h2>
            <small>{ar ? "إجمالي قيمة الكميات" : "Total value of stock"}</small>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon orange">!</div>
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
                ? `لديك ${products.length} منتجات مسجلة`
                : `You have ${products.length} registered products`}
            </p>
          </div>

          <div className="products-controls">
            <div className="products-search">
              <span>⌕</span>
              <input
                type="text"
                placeholder={ar ? "ابحث عن منتج..." : "Search products..."}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label={ar ? "تصفية حسب التصنيف" : "Filter by category"}
            >
              <option value="All">
                {ar ? "كل التصنيفات" : "All Categories"}
              </option>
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
              {filteredProducts.length > 0 ? (
                filteredProducts.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <div className="product-name-cell">
                        <div className="product-avatar">◈</div>
                        <div>
                          <strong>{product.name}</strong>
                          <small>#{product.id}</small>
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
                          Number(product.stock) <= 5
                            ? "low"
                            : "available"
                        }`}
                      >
                        {Number(product.stock) <= 5
                          ? ar ? "مخزون منخفض" : "Low Stock"
                          : ar ? "متوفر" : "In Stock"}
                      </span>
                    </td>

                    <td>
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        style={{
                          border: "1px solid #dbe2ea",
                          borderRadius: "8px",
                          padding: "7px 12px",
                          background: "#fff",
                          color: "#14213d",
                          cursor: "pointer",
                        }}
                      >
                        ✎ {ar ? "تعديل" : "Edit"}
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="products-empty">
                    <span>⌕</span>
                    <strong>
                      {ar ? "لا توجد منتجات" : "No products found"}
                    </strong>
                    <small>
                      {ar
                        ? "جرّب تغيير كلمة البحث أو التصنيف."
                        : "Try changing your search or category filter."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="products-table-footer">
          {ar
            ? `عرض ${filteredProducts.length} من ${products.length} منتج`
            : `Showing ${filteredProducts.length} of ${products.length} products`}
        </div>
      </div>

      {showModal && (
        <div
          className="product-modal-overlay"
          onClick={closeModal}
        >
          <div
            className="product-modal"
            onClick={(e) => e.stopPropagation()}
          >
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

              <div className="product-modal-actions">
                <button
                  type="button"
                  className="product-cancel-btn"
                  onClick={closeModal}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>

                <button type="submit" className="add-product-btn">
                  {editingProduct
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
