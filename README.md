# 💼 NEXORA — Egyptian Business Management System (ERP)

A full-stack **MERN** ERP system built for Egyptian businesses, covering the full operations cycle: sales, purchasing, inventory, treasury, accounting, payroll, assets, and tax reporting — with an Arabic (RTL) interface.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-1f6feb?style=for-the-badge&logo=vercel&logoColor=white)](https://business-manager-nine-theta.vercel.app)
![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?style=for-the-badge&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)

## ✨ Features

- **Sales & POS** — quotations, sales invoices, returns, discounts, installments, and collections
- **Purchasing & Inventory** — purchase orders/invoices, multi-warehouse stock, transfers, and inventory counts
- **Accounting** — double-entry journal, chart of accounts, trial balance, income statement, and balance sheet
- **Treasury & Banking** — cash boxes, bank accounts, receipts, payments, and cheques
- **HR & Payroll** — employees, attendance, leave, and payroll with tax/insurance deductions
- **Fixed Assets** — asset register with depreciation tracking
- **Taxes** — VAT and withholding tax handling aligned with Egyptian regulations
- **Reports & Dashboard** — KPIs, charts, and exportable reports (PDF/Excel)
- **Security** — JWT authentication with role-based access control (RBAC)

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS, React Router, React Query, React Hook Form, Recharts |
| Backend | Node.js, Express 5, MongoDB (Mongoose), JWT |
| Tooling | Vercel deployment, Lighthouse CI |

## 📁 Project Structure

```
business-management-system/
├── frontend/   # React + Vite client (see frontend/README.md for full Arabic docs)
├── backend/    # Node.js + Express API
└── docs/       # Project documentation
```

## 🚀 Getting Started

```bash
# Clone
git clone https://github.com/eslamyf/business-management-system.git
cd business-management-system

# Backend
cd backend
npm install
# Create a .env file with your MongoDB connection string and JWT secret
npm run dev

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

For detailed Arabic documentation of every module, see [`frontend/README.md`](frontend/README.md).

## 🌐 Live Demo

https://business-manager-nine-theta.vercel.app

## 👨‍💻 Author

**Eslam Yasser** — [GitHub](https://github.com/eslamyf) · [LinkedIn](https://www.linkedin.com/in/eslamyf/) · [Portfolio](https://eslam-yasser-portfolio.vercel.app/)
