# NEXORA — Full-Stack MERN Business Management System

A production-ready bilingual (Arabic RTL / English LTR) business management platform built with the **MERN Stack** (MongoDB, Express.js, React, Node.js).

## Features

- **Authentication & RBAC**: JWT authentication, bcrypt password hashing, protected routes (`React Router`), and role-based access control (`admin`, `manager`, `staff`).
- **Customers Management**: Full CRUD, customer details modal with live sales history, search, status management, and pagination.
- **Inventory & Products**: Full CRUD, low-stock alerts, automatic stock adjustment logs.
- **Sales & Purchases**: Full invoice CRUD, real-time stock validation & reconciliation, automatic treasury entries, and A4 invoice printing.
- **Sales Returns**: Remaining-quantity enforcement, automatic stock restoration, and stock movement logging.
- **Stock Movements**: Filterable ledger (product, type, date range, search) with lazy-loaded Excel export (`xlsx`) and formula-injection sanitization.
- **Expenses & Accounting**: Expense tracking by category/payment method and unified real-time financial summary.
- **Global Search, Notifications & Settings**: Live cross-entity search, real-time low-stock & pending-invoice notifications, and persistent business/profile settings.

## Tech Stack

- **Frontend**: React 19, Vite 8, React Router 7, Axios, Font Awesome 6, SheetJS (`xlsx`)
- **Backend**: Node.js, Express 5, Mongoose 8, MongoDB, JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`

## Prerequisites

- Node.js 20+
- MongoDB 6+ running locally (default `mongodb://127.0.0.1:27017`) or MongoDB Atlas URI

## Setup & Installation

### 1. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
# Edit backend/.env and set a strong JWT_SECRET and MONGODB_URI
npm run seed
npm run dev
```

Default seeded admin account (for initial local setup — change password immediately in Settings):
- **Email**: `admin@nexora.com`
- **Password**: `Admin@123`

### 2. Frontend Setup

```bash
# From project root
npm install
npm run dev
```

Optional frontend environment variable (`.env` in root):
```env
VITE_API_URL=http://localhost:5000/api
```

## Testing & Verification

```bash
# Frontend ESLint + production build
npm run lint
npm run build

# Frontend utility unit tests
node --test src/utils/formatters.test.js

# Backend unit & live MongoDB integration tests
cd backend
npm test
```

## Production Deployment Checklist

1. Set `NODE_ENV=production`, a strong 32+ character `JWT_SECRET`, production `MONGODB_URI`, and exact `CORS_ORIGIN` in `backend/.env`.
2. Build the frontend (`npm run build`) and serve `dist/` behind Nginx / Vercel / Netlify with SPA fallback (`index.html`) and `VITE_API_URL` pointing to your backend API.
3. Run the backend with a process manager (`pm2 start backend/server.js --name nexora-api`) and monitor `GET /health`.
