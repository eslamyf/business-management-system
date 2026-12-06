import { useCallback, useMemo, useState } from "react";
import Pagination from "../components/Pagination";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { formatCurrencyEGP, formatDisplayDate, getCurrentMonth } from "../utils/formatters";

const PAGE_SIZE = 10;

const INITIAL_FORM = {
  name: "",
  email: "",
  phone: "",
  address: "",
  status: "Active",
};

export default function Customers() {
  const { language } = useLanguage();
  const { user } = useAuth();
  const {
    customers,
    createCustomer,
    updateCustomer,
    deleteCustomer,
    getCustomerDetails,
  } = useData();
  const { showToast, confirm } = useToast();
  const ar = language === "ar";
  const canDelete = user?.role === "admin" || user?.role === "manager";

  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [viewingCustomer, setViewingCustomer] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [formData, setFormData] = useState(INITIAL_FORM);

  const currentMonth = useMemo(() => getCurrentMonth(), []);

  const { activeCount, newCustomersCount } = useMemo(() => {
    let active = 0;
    let addedThisMonth = 0;

    for (const customer of customers) {
      if (customer.status === "Active") active += 1;
      if (customer.createdAt?.startsWith(currentMonth)) addedThisMonth += 1;
    }

    return { activeCount: active, newCustomersCount: addedThisMonth };
  }, [customers, currentMonth]);

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return customers;

    return customers.filter((customer) =>
      `${customer.name || ""} ${customer.email || ""} ${customer.phone || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [customers, search]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedCustomers = useMemo(
    () => filteredCustomers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredCustomers, safePage]
  );

  const closeModal = useCallback(() => {
    setShowModal(false);
    setEditingCustomer(null);
    setFormData(INITIAL_FORM);
  }, []);

  const closeDetails = useCallback(() => {
    setViewingCustomer(null);
  }, []);

  useEscapeKey(showModal, closeModal);
  useEscapeKey(Boolean(viewingCustomer), closeDetails);

  function openAddModal() {
    setEditingCustomer(null);
    setFormData(INITIAL_FORM);
    setShowModal(true);
  }

  function openEditModal(customer) {
    setViewingCustomer(null);
    setEditingCustomer(customer);
    setFormData({
      name: customer.name || "",
      email: customer.email || "",
      phone: customer.phone || "",
      address: customer.address || "",
      status: customer.status || "Active",
    });
    setShowModal(true);
  }

  async function handleViewCustomer(customer) {
    setViewingCustomer({ ...customer, recentSales: [] });
    setLoadingDetails(true);
    try {
      const details = await getCustomerDetails(customer.id);
      setViewingCustomer(details);
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر تحميل تفاصيل العميل.", "Failed to load details."), "error");
    } finally {
      setLoadingDetails(false);
    }
  }

  async function handleDelete(customer) {
    const confirmed = await confirm({
      title: ar ? "حذف العميل" : "Delete Customer",
      message: ar
        ? `هل أنت متأكد من حذف العميل "${customer.name}"؟ لا يمكن التراجع عن هذا الإجراء.`
        : `Are you sure you want to delete "${customer.name}"? This action cannot be undone.`,
      confirmText: ar ? "حذف العميل" : "Delete",
      cancelText: ar ? "إلغاء" : "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteCustomer(customer.id);
      setViewingCustomer(null);
      showToast(ar ? "تم حذف العميل بنجاح" : "Customer deleted successfully", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حذف العميل.", "Failed to delete customer."), "error");
    }
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const payload = {
      name: formData.name.trim(),
      email: formData.email.trim(),
      phone: formData.phone.trim(),
      address: formData.address.trim(),
      status: formData.status,
    };

    if (!payload.name || !payload.email) {
      showToast(ar ? "أدخل الاسم والبريد الإلكتروني." : "Name and email are required.", "error");
      return;
    }

    setSubmitting(true);
    try {
      if (editingCustomer) {
        await updateCustomer(editingCustomer.id, payload);
        showToast(ar ? "تم تحديث بيانات العميل بنجاح" : "Customer updated successfully", "success");
      } else {
        await createCustomer(payload);
        showToast(ar ? "تم إضافة العميل بنجاح" : "Customer added successfully", "success");
      }
      closeModal();
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حفظ العميل.", "Failed to save customer."), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="customers-page">
      <div className="customers-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة العملاء" : "CUSTOMER MANAGEMENT"}
          </span>

          <h1 className="customers-title">
            {ar ? "العملاء" : "Customers"}
          </h1>

          <p>
            {ar
              ? "إدارة ومتابعة جميع عملائك من مكان واحد."
              : "Manage and track all your customers in one place."}
          </p>
        </div>

        <button
          type="button"
          className="primary-btn customers-add-btn"
          onClick={openAddModal}
        >
          <i className="fa-solid fa-plus" aria-hidden="true" />
          {ar ? "إضافة عميل جديد" : "Add New Customer"}
        </button>
      </div>

      <div className="customers-stats">
        <div className="stat-card customer-stat-card">
          <div className="customer-stat-icon blue"><i className="fa-solid fa-users" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "إجمالي العملاء" : "Total Customers"}</span>
            <h2>{customers.length}</h2>
            <small>{ar ? "جميع العملاء المسجلين" : "All registered customers"}</small>
          </div>
        </div>

        <div className="stat-card customer-stat-card">
          <div className="customer-stat-icon green"><i className="fa-solid fa-user-check" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "العملاء النشطون" : "Active Customers"}</span>
            <h2>{activeCount}</h2>
            <small>{ar ? "العملاء الحاليون" : "Currently active customers"}</small>
          </div>
        </div>

        <div className="stat-card customer-stat-card">
          <div className="customer-stat-icon purple"><i className="fa-solid fa-user-plus" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "عملاء جدد هذا الشهر" : "New This Month"}</span>
            <h2>{newCustomersCount}</h2>
            <small>{ar ? "العملاء المضافون حديثاً" : "Recently added customers"}</small>
          </div>
        </div>
      </div>

      <div className="panel customers-table-panel">
        <div className="customers-table-header">
          <div>
            <h3>{ar ? "جميع العملاء" : "All Customers"}</h3>
            <p>
              {ar
                ? `لديك ${customers.length} عميل مسجل في النظام`
                : `You have ${customers.length} customers registered`}
            </p>
          </div>

          <div className="customer-search-box">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <input
              placeholder={ar ? "ابحث عن عميل..." : "Search customers..."}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                aria-label={ar ? "مسح البحث" : "Clear search"}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="transactions-table-wrap">
          <table className="transactions-table customers-table">
            <thead>
              <tr>
                <th>{ar ? "بيانات العميل" : "Customer Details"}</th>
                <th>{ar ? "رقم الهاتف" : "Phone Number"}</th>
                <th>{ar ? "الطلبات" : "Orders"}</th>
                <th>{ar ? "الحالة" : "Status"}</th>
                <th>{ar ? "الإجراء" : "Action"}</th>
              </tr>
            </thead>

            <tbody>
              {paginatedCustomers.length > 0 ? (
                paginatedCustomers.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <div className="customer-name-cell">
                        <div className="customer-avatar">
                          {(customer.name || "?").charAt(0).toUpperCase()}
                        </div>

                        <div className="customer-details">
                          <strong>{customer.name}</strong>
                          <small>{customer.email}</small>
                        </div>
                      </div>
                    </td>

                    <td>{customer.phone || "—"}</td>

                    <td>
                      <span className="customer-orders-count">
                        {customer.orders || 0}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`status-badge ${
                          customer.status === "Active" ? "completed" : "pending"
                        }`}
                      >
                        {customer.status === "Active"
                          ? ar ? "نشط" : "Active"
                          : ar ? "غير نشط" : "Inactive"}
                      </span>
                    </td>

                    <td>
                      <div className="table-actions-row">
                        <button
                          type="button"
                          className="customer-view-btn"
                          onClick={() => handleViewCustomer(customer)}
                        >
                          <i className="fa-solid fa-eye" aria-hidden="true" style={{ fontSize: "12px" }} />
                          <span>{ar ? "عرض" : "View"}</span>
                        </button>

                        <button
                          type="button"
                          className="table-action-btn"
                          onClick={() => openEditModal(customer)}
                        >
                          <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                          <span>{ar ? "تعديل" : "Edit"}</span>
                        </button>

                        {canDelete && (
                          <button
                            type="button"
                            className="table-action-btn danger"
                            onClick={() => handleDelete(customer)}
                            aria-label={ar ? "حذف العميل" : "Delete customer"}
                          >
                            <i className="fa-solid fa-trash" aria-hidden="true" />
                            <span>{ar ? "حذف" : "Delete"}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="customers-empty">
                    <span><i className="fa-solid fa-magnifying-glass" aria-hidden="true" /></span>
                    <strong>{ar ? "لا توجد نتائج" : "No results found"}</strong>
                    <small>
                      {ar
                        ? "أضف عميلاً جديداً أو جرّب البحث بكلمة أخرى."
                        : "Add a new customer or try another search term."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="customers-table-footer table-footer-split">
          <span>
            {ar
              ? `عرض ${paginatedCustomers.length} من ${filteredCustomers.length} عميل`
              : `Showing ${paginatedCustomers.length} of ${filteredCustomers.length} customers`}
          </span>
          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
            isArabic={ar}
          />
        </div>
      </div>

      {/* Customer Details Modal */}
      {viewingCustomer && (
        <div
          className="customer-modal-overlay"
          onClick={closeDetails}
          role="dialog"
          aria-modal="true"
          aria-label={ar ? "تفاصيل العميل" : "Customer Details"}
        >
          <div className="customer-modal customer-modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="customer-modal-header">
              <div className="customer-profile-banner">
                <div className="customer-banner-avatar">
                  {(viewingCustomer.name || "?").charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="customer-banner-title-row">
                    <h2>{viewingCustomer.name}</h2>
                    <span
                      className={`status-badge ${
                        viewingCustomer.status === "Active" ? "completed" : "pending"
                      }`}
                    >
                      {viewingCustomer.status === "Active"
                        ? ar ? "نشط" : "Active"
                        : ar ? "غير نشط" : "Inactive"}
                    </span>
                  </div>
                  <p>
                    {viewingCustomer.email} · #{String(viewingCustomer.id).slice(-6)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="customer-modal-close"
                onClick={closeDetails}
                aria-label={ar ? "إغلاق" : "Close"}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <div className="customer-kpi-strip">
              <div className="customer-kpi-box blue">
                <span><i className="fa-solid fa-bag-shopping" aria-hidden="true" /> {ar ? "إجمالي الطلبات" : "Total Orders"}</span>
                <strong>{viewingCustomer.stats?.invoiceCount ?? viewingCustomer.orders ?? 0}</strong>
              </div>
              <div className="customer-kpi-box purple">
                <span><i className="fa-solid fa-coins" aria-hidden="true" /> {ar ? "إجمالي المشتريات" : "Total Spent"}</span>
                <strong>{formatCurrencyEGP(viewingCustomer.stats?.totalSpent || 0)}</strong>
              </div>
              <div className="customer-kpi-box green">
                <span><i className="fa-solid fa-circle-check" aria-hidden="true" /> {ar ? "المدفوع" : "Paid"}</span>
                <strong>{formatCurrencyEGP(viewingCustomer.stats?.paidAmount || 0)}</strong>
              </div>
              <div className="customer-kpi-box orange">
                <span><i className="fa-solid fa-clock" aria-hidden="true" /> {ar ? "المستحقات المعلّقة" : "Pending Balance"}</span>
                <strong>{formatCurrencyEGP(viewingCustomer.stats?.pendingAmount || 0)}</strong>
              </div>
            </div>

            <div className="details-info-grid">
              <div>
                <span><i className="fa-solid fa-phone" aria-hidden="true" /> {ar ? "رقم الهاتف" : "Phone"}</span>
                <strong>{viewingCustomer.phone || "—"}</strong>
              </div>
              <div>
                <span><i className="fa-solid fa-envelope" aria-hidden="true" /> {ar ? "البريد الإلكتروني" : "Email"}</span>
                <strong>{viewingCustomer.email || "—"}</strong>
              </div>
              <div>
                <span><i className="fa-solid fa-location-dot" aria-hidden="true" /> {ar ? "العنوان" : "Address"}</span>
                <strong>{viewingCustomer.address || "—"}</strong>
              </div>
              <div>
                <span><i className="fa-solid fa-calendar-plus" aria-hidden="true" /> {ar ? "تاريخ التسجيل" : "Joined Date"}</span>
                <strong>
                  {viewingCustomer.createdAt
                    ? formatDisplayDate(String(viewingCustomer.createdAt).slice(0, 10), ar)
                    : "—"}
                </strong>
              </div>
              <div>
                <span><i className="fa-solid fa-receipt" aria-hidden="true" /> {ar ? "آخر عملية شراء" : "Last Order"}</span>
                <strong>
                  {viewingCustomer.stats?.lastOrderDate
                    ? formatDisplayDate(viewingCustomer.stats.lastOrderDate, ar)
                    : ar ? "لا يوجد بعد" : "None yet"}
                </strong>
              </div>
              <div>
                <span><i className="fa-solid fa-id-badge" aria-hidden="true" /> {ar ? "معرّف العميل" : "Customer ID"}</span>
                <strong>#{String(viewingCustomer.id).slice(-6)}</strong>
              </div>
            </div>

            <div className="details-section">
              <h4>
                <i className="fa-solid fa-file-invoice-dollar" aria-hidden="true" />{" "}
                {ar ? "سجل فواتير العميل" : "Customer Invoices History"}
              </h4>
              {loadingDetails ? (
                <p className="details-muted">
                  <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />{" "}
                  {ar ? "جاري تحميل الفواتير..." : "Loading invoices..."}
                </p>
              ) : viewingCustomer.recentSales?.length > 0 ? (
                <div className="transactions-table-wrap customer-details-table-wrap">
                  <table className="transactions-table customer-details-table">
                    <thead>
                      <tr>
                        <th>{ar ? "الفاتورة" : "Invoice"}</th>
                        <th>{ar ? "البيان" : "Details"}</th>
                        <th>{ar ? "التاريخ" : "Date"}</th>
                        <th>{ar ? "الحالة" : "Status"}</th>
                        <th>{ar ? "المبلغ" : "Amount"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewingCustomer.recentSales.map((sale) => (
                        <tr key={sale.id}>
                          <td><strong>#{String(sale.id).slice(-6)}</strong></td>
                          <td>{sale.description || sale.productName}</td>
                          <td>{sale.date}</td>
                          <td>
                            <span
                              className={`status-badge ${
                                sale.status === "Paid" ? "completed" : "pending"
                              }`}
                            >
                              {sale.status === "Paid"
                                ? ar ? "مدفوعة" : "Paid"
                                : ar ? "معلّقة" : "Pending"}
                            </span>
                          </td>
                          <td><strong>{formatCurrencyEGP(sale.amount)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="details-empty-box">
                  <i className="fa-solid fa-file-circle-xmark" aria-hidden="true" />
                  <span>
                    {ar ? "لا توجد فواتير مسجلة لهذا العميل حتى الآن." : "No invoices recorded for this customer yet."}
                  </span>
                </div>
              )}
            </div>

            <div className="customer-modal-actions">
              {canDelete && (
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => handleDelete(viewingCustomer)}
                >
                  <i className="fa-solid fa-trash" aria-hidden="true" />
                  <span>{ar ? "حذف العميل" : "Delete"}</span>
                </button>
              )}
              <button
                type="button"
                className="customer-cancel-btn"
                onClick={() => openEditModal(viewingCustomer)}
              >
                <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                <span>{ar ? "تعديل البيانات" : "Edit"}</span>
              </button>
              <button type="button" className="primary-btn" onClick={closeDetails}>
                {ar ? "إغلاق" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {showModal && (
        <div
          className="customer-modal-overlay"
          onClick={closeModal}
          role="dialog"
          aria-modal="true"
          aria-label={
            editingCustomer
              ? ar ? "تعديل بيانات العميل" : "Edit Customer"
              : ar ? "إضافة عميل جديد" : "Add New Customer"
          }
        >
          <div className="customer-modal" onClick={(e) => e.stopPropagation()}>
            <div className="customer-modal-header">
              <div className="customer-modal-title-wrap">
                <div className="customer-modal-icon">
                  <i className={editingCustomer ? "fa-solid fa-user-pen" : "fa-solid fa-user-plus"} aria-hidden="true" />
                </div>
                <div>
                  <h2>
                    {editingCustomer
                      ? ar ? "تعديل بيانات العميل" : "Edit Customer"
                      : ar ? "إضافة عميل جديد" : "Add New Customer"}
                  </h2>
                  <p>
                    {ar
                      ? "أدخل بيانات العميل بدقة لحفظها في قاعدة البيانات."
                      : "Enter the customer information below to save to database."}
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="customer-modal-close"
                onClick={closeModal}
                aria-label={ar ? "إغلاق" : "Close"}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="customer-modal-form">
              <div className="customer-form-group">
                <label>
                  <i className="fa-solid fa-user" aria-hidden="true" />
                  <span>{ar ? "الاسم بالكامل" : "Full Name"}</span>
                </label>
                <input
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder={ar ? "أدخل اسم العميل" : "Enter customer name"}
                  maxLength={120}
                  autoFocus
                  required
                />
              </div>

              <div className="customer-form-row">
                <div className="customer-form-group">
                  <label>
                    <i className="fa-solid fa-envelope" aria-hidden="true" />
                    <span>{ar ? "البريد الإلكتروني" : "Email Address"}</span>
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="example@email.com"
                    maxLength={160}
                    required
                  />
                </div>

                <div className="customer-form-group">
                  <label>
                    <i className="fa-solid fa-phone" aria-hidden="true" />
                    <span>{ar ? "رقم الهاتف" : "Phone Number"}</span>
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder={ar ? "أدخل رقم الهاتف" : "Enter phone number"}
                    maxLength={30}
                    required
                  />
                </div>
              </div>

              {editingCustomer && (
                <div className="customer-form-group">
                  <label>
                    <i className="fa-solid fa-circle-dot" aria-hidden="true" />
                    <span>{ar ? "الحالة" : "Status"}</span>
                  </label>
                  <select name="status" value={formData.status} onChange={handleChange}>
                    <option value="Active">{ar ? "نشط" : "Active"}</option>
                    <option value="Inactive">{ar ? "غير نشط" : "Inactive"}</option>
                  </select>
                </div>
              )}

              <div className="customer-form-group">
                <label>
                  <i className="fa-solid fa-location-dot" aria-hidden="true" />
                  <span>{ar ? "العنوان" : "Address"}</span>
                </label>
                <textarea
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  placeholder={ar ? "أدخل عنوان العميل بالتفصيل..." : "Enter customer full address..."}
                  maxLength={300}
                  rows="3"
                />
              </div>

              <div className="customer-modal-actions">
                <button
                  type="button"
                  className="customer-cancel-btn"
                  onClick={closeModal}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>

                <button type="submit" className="primary-btn" disabled={submitting}>
                  <i className={submitting ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-floppy-disk"} aria-hidden="true" />
                  <span>
                    {submitting
                      ? ar ? "جاري الحفظ..." : "Saving..."
                      : editingCustomer
                        ? ar ? "حفظ التعديلات" : "Save Changes"
                        : ar ? "حفظ العميل" : "Save Customer"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
