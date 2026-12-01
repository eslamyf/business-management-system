
import { useState } from "react";
import { useLanguage } from "../LanguageContext";
import { useData } from "../DataContext.jsx";

export default function Customers() {
  const { language } = useLanguage();
  const { customers, setCustomers } = useData();
  const ar = language === "ar";

  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
  });

  const activeCount = customers.filter(
    (customer) => customer.status === "Active"
  ).length;

  const currentMonth = new Date().toISOString().slice(0, 7);

  const newCustomersCount = customers.filter(
    (customer) => customer.createdAt?.startsWith(currentMonth)
  ).length;

  const filteredCustomers = customers.filter((customer) =>
    `${customer.name} ${customer.email} ${customer.phone}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function handleChange(e) {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  }

  function handleSubmit(e) {
    e.preventDefault();

    const newCustomer = {
      id: Date.now(),
      ...formData,
      orders: 0,
      status: "Active",
      createdAt: new Date().toISOString(),
    };

    setCustomers((current) => [newCustomer, ...current]);
    setFormData({
      name: "",
      email: "",
      phone: "",
      address: "",
    });
    setShowModal(false);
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
          className="primary-btn customers-add-btn"
          onClick={() => setShowModal(true)}
        >
          <span>+</span>
          {ar ? "إضافة عميل جديد" : "Add New Customer"}
        </button>
      </div>

      <div className="customers-stats">
        <div className="stat-card customer-stat-card">
          <div className="customer-stat-icon blue">♙</div>
          <div>
            <span>{ar ? "إجمالي العملاء" : "Total Customers"}</span>
            <h2>{customers.length}</h2>
            <small>
              {ar ? "جميع العملاء المسجلين" : "All registered customers"}
            </small>
          </div>
        </div>

        <div className="stat-card customer-stat-card">
          <div className="customer-stat-icon green">✓</div>
          <div>
            <span>{ar ? "العملاء النشطون" : "Active Customers"}</span>
            <h2>{activeCount}</h2>
            <small>
              {ar ? "العملاء الحاليون" : "Currently active customers"}
            </small>
          </div>
        </div>

        <div className="stat-card customer-stat-card">
          <div className="customer-stat-icon purple">✦</div>
          <div>
            <span>
              {ar ? "عملاء جدد هذا الشهر" : "New This Month"}
            </span>
            <h2>{newCustomersCount}</h2>
            <small>
              {ar ? "العملاء المضافون حديثاً" : "Recently added customers"}
            </small>
          </div>
        </div>
      </div>

      <div className="panel customers-table-panel">
        <div className="customers-table-header">
          <div>
            <h3>{ar ? "جميع العملاء" : "All Customers"}</h3>
            <p>
              {ar
                ? `لديك ${customers.length} عملاء مسجلين في النظام`
                : `You have ${customers.length} customers registered`}
            </p>
          </div>

          <div className="customer-search-box">
            <span>⌕</span>
            <input
              placeholder={ar ? "ابحث عن عميل..." : "Search customers..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label={ar ? "مسح البحث" : "Clear search"}
              >
                ×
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
              {filteredCustomers.length > 0 ? (
                filteredCustomers.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <div className="customer-name-cell">
                        <div className="customer-avatar">
                          {customer.name.charAt(0).toUpperCase()}
                        </div>

                        <div className="customer-details">
                          <strong>{customer.name}</strong>
                          <small>{customer.email}</small>
                        </div>
                      </div>
                    </td>

                    <td>{customer.phone}</td>

                    <td>
                      <span className="customer-orders-count">
                        {customer.orders}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`status-badge ${
                          customer.status === "Active"
                            ? "completed"
                            : "pending"
                        }`}
                      >
                        {customer.status === "Active"
                          ? ar ? "نشط" : "Active"
                          : ar ? "غير نشط" : "Inactive"}
                      </span>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="customer-view-btn"
                      >
                        {ar ? "عرض" : "View"}
                        <span>↗</span>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="customers-empty">
                    <span>⌕</span>
                    <strong>
                      {ar ? "لا توجد نتائج" : "No results found"}
                    </strong>
                    <small>
                      {ar
                        ? "جرب البحث باستخدام اسم أو رقم هاتف آخر."
                        : "Try searching with another name or phone number."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="customers-table-footer">
          {ar
            ? `عرض ${filteredCustomers.length} من ${customers.length} عميل`
            : `Showing ${filteredCustomers.length} of ${customers.length} customers`}
        </div>
      </div>

      {showModal && (
        <div
          className="customer-modal-overlay"
          onClick={() => setShowModal(false)}
        >
          <div
            className="customer-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="customer-modal-header">
              <div>
                <h2>{ar ? "إضافة عميل جديد" : "Add New Customer"}</h2>
                <p>
                  {ar
                    ? "أدخل بيانات العميل التالية."
                    : "Enter the customer information below."}
                </p>
              </div>

              <button
                type="button"
                className="customer-modal-close"
                onClick={() => setShowModal(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="customer-form-group">
                <label>{ar ? "الاسم بالكامل" : "Full Name"}</label>
                <input
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder={ar ? "أدخل اسم العميل" : "Enter customer name"}
                  required
                />
              </div>

              <div className="customer-form-group">
                <label>{ar ? "البريد الإلكتروني" : "Email Address"}</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="example@email.com"
                  required
                />
              </div>

              <div className="customer-form-group">
                <label>{ar ? "رقم الهاتف" : "Phone Number"}</label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder={ar ? "أدخل رقم الهاتف" : "Enter phone number"}
                  required
                />
              </div>

              <div className="customer-form-group">
                <label>{ar ? "العنوان" : "Address"}</label>
                <textarea
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  placeholder={ar ? "أدخل عنوان العميل" : "Enter customer address"}
                  rows="3"
                />
              </div>

              <div className="customer-modal-actions">
                <button
                  type="button"
                  className="customer-cancel-btn"
                  onClick={() => setShowModal(false)}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>

                <button type="submit" className="primary-btn">
                  {ar ? "حفظ العميل" : "Save Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
