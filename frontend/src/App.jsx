import { Suspense, useCallback, useEffect, useState } from "react";
import { SkulletProvider } from "skullet/react";
import { lazyWithRetry } from "./utils/lazyWithRetry";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import Login from "./pages/Login";
import Sidebar from "./components/Sidebar";
import Navbar from "./components/Navbar";
import ErrorBoundary from "./components/ErrorBoundary";
import ProtectedRoute from "./components/ProtectedRoute";
import PageSkeleton from "./components/PageSkeleton";
import { LanguageProvider } from "./LanguageContext";
import { useLanguage } from "./context/languageContext";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "./context/authContext";
import { ToastProvider } from "./ToastContext";
import { DataProvider } from "./DataContext.jsx";
import { useData } from "./context/dataContext";
import { useEscapeKey } from "./hooks/useEscapeKey";
import { getDefaultRouteForUser } from "./utils/permissions";
import "./App.css";
import "./styles/enterprise.css";

const Dashboard = lazyWithRetry(() => import("./pages/Dashboard"));
const CustomerPortal = lazyWithRetry(() => import("./pages/CustomerPortal"));
const Customers = lazyWithRetry(() => import("./pages/Customers"));
const Products = lazyWithRetry(() => import("./pages/Products"));
const ItemsCatalog = lazyWithRetry(() => import("./pages/ItemsCatalog"));
const Sales = lazyWithRetry(() => import("./pages/Sales"));
const Purchases = lazyWithRetry(() => import("./pages/Purchases"));
const Returns = lazyWithRetry(() => import("./pages/Returns"));
const Accounting = lazyWithRetry(() => import("./pages/Accounting"));
const ChartOfAccounts = lazyWithRetry(() => import("./pages/ChartOfAccounts"));
const GeneralLedger = lazyWithRetry(() => import("./pages/GeneralLedger"));
const Treasury = lazyWithRetry(() => import("./pages/Treasury"));
const SalesErp = lazyWithRetry(() => import("./pages/SalesErp"));
const TaxEta = lazyWithRetry(() => import("./pages/TaxEta"));
const PurchasingErp = lazyWithRetry(() => import("./pages/PurchasingErp"));
const FinancialReports = lazyWithRetry(() => import("./pages/FinancialReports"));
const HrPayroll = lazyWithRetry(() => import("./pages/HrPayroll"));
const AssetsAndProjects = lazyWithRetry(() => import("./pages/AssetsAndProjects"));
const CrmAndDesigner = lazyWithRetry(() => import("./pages/CrmAndDesigner"));
const Expenses = lazyWithRetry(() => import("./pages/Expenses"));
const StockMovements = lazyWithRetry(() => import("./pages/StockMovements"));
const StockAdjustments = lazyWithRetry(() => import("./pages/StockAdjustments"));
const Settings = lazyWithRetry(() => import("./pages/Settings"));
const MasterData = lazyWithRetry(() => import("./pages/MasterData"));
const Representatives = lazyWithRetry(() => import("./pages/Representatives"));
const PosWorkspace = lazyWithRetry(() => import("./pages/PosWorkspace"));

function PageLoadingFallback({ isArabic }) {
  return <PageSkeleton label={isArabic ? "جاري تحميل الصفحة..." : "Loading page..."} />;
}

function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { language } = useLanguage();
  const { user } = useAuth();
  const { loading, error, refreshData } = useData();
  const location = useLocation();
  const isArabic = language === "ar";
  const defaultHome = getDefaultRouteForUser(user);

  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const handleToggleSidebar = useCallback(() => setSidebarOpen((prev) => !prev), []);

  useEscapeKey(sidebarOpen, handleCloseSidebar);

  // Prefetch core navigation chunks during idle time after initial load settles (skips active route)
  useEffect(() => {
    const currentPath = location.pathname;
    const routes = [
      ["/dashboard", () => import("./pages/Dashboard")],
      ["/sales-erp", () => import("./pages/SalesErp")],
      ["/general-ledger", () => import("./pages/GeneralLedger")],
      ["/treasury", () => import("./pages/Treasury")],
      ["/purchasing-erp", () => import("./pages/PurchasingErp")],
      ["/reports", () => import("./pages/FinancialReports")],
      ["/pos-workspace", () => import("./pages/PosWorkspace")],
    ];
    const prefetchCoreRoutes = () => {
      for (const [path, loader] of routes) {
        if (path !== currentPath) loader().catch(() => {});
      }
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(prefetchCoreRoutes, { timeout: 5000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(prefetchCoreRoutes, 3000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`app-layout ${sidebarOpen ? "sidebar-open" : ""}`}
      dir={isArabic ? "rtl" : "ltr"}
    >
      <Sidebar isOpen={sidebarOpen} onClose={handleCloseSidebar} />

      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={handleCloseSidebar}
          aria-hidden="true"
        />
      )}

      <main className="main-area">
        <Navbar onToggleSidebar={handleToggleSidebar} />
        <div className="page-content">
          {error && (
            <div className="api-error-banner" role="alert">
              <div>
                <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                <span>{error}</span>
              </div>
              <button type="button" className="pagination-btn" onClick={refreshData}>
                <i className="fa-solid fa-rotate-right" aria-hidden="true" />
                <span>{isArabic ? "إعادة المحاولة" : "Retry"}</span>
              </button>
            </div>
          )}

          {loading ? (
            <PageLoadingFallback isArabic={isArabic} />
          ) : (
            <ErrorBoundary key={location.pathname}>
              <Suspense fallback={<PageLoadingFallback isArabic={isArabic} />}>
                <Routes>
                  <Route path="/customer-portal" element={<CustomerPortal />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/customers" element={<Customers />} />
                  <Route path="/products" element={<Products />} />
                  <Route path="/items-catalog" element={<ItemsCatalog />} />
                  <Route path="/sales" element={<Sales />} />
                  <Route path="/purchases" element={<Purchases />} />
                  <Route path="/returns" element={<Returns />} />
                  <Route path="/stock-movements" element={<StockMovements />} />
                  <Route path="/stock-adjustments/in" element={<StockAdjustments mode="IN" />} />
                  <Route path="/stock-adjustments/out" element={<StockAdjustments mode="OUT" />} />
                  <Route path="/expenses" element={<Expenses />} />
                  <Route path="/accounting" element={<Accounting />} />
                  <Route path="/chart-of-accounts" element={<ChartOfAccounts />} />
                  <Route path="/general-ledger" element={<GeneralLedger />} />
                  <Route path="/treasury" element={<Treasury />} />
                  <Route path="/sales-erp" element={<SalesErp />} />
                  <Route path="/tax-eta" element={<TaxEta />} />
                  <Route path="/purchasing-erp" element={<PurchasingErp />} />
                  <Route path="/reports" element={<FinancialReports />} />
                  <Route path="/hr-payroll" element={<HrPayroll />} />
                  <Route path="/assets-projects" element={<AssetsAndProjects />} />
                  <Route path="/crm-erp" element={<CrmAndDesigner />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/master-data" element={<MasterData />} />
                  <Route path="/representatives" element={<Representatives />} />
                  <Route path="/pos-workspace" element={<PosWorkspace />} />
                  <Route path="/" element={<Navigate to={defaultHome} replace />} />
                  <Route path="*" element={<Navigate to={defaultHome} replace />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          )}
        </div>
      </main>
    </div>
  );
}

function AppRoutes() {
  const { language } = useLanguage();
  const isArabic = language === "ar";

  return (
    <Suspense fallback={<PageLoadingFallback isArabic={isArabic} />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Navigate to="/login" replace />} />
        <Route
          path="/*"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        />
      </Routes>
    </Suspense>
  );
}

const SKULLET_THEME = {
  light: {
    base: "rgb(226 232 240 / 0.85)",
    highlight: "rgb(255 255 255 / 0.78)",
  },
  animation: "shimmer",
  speed: "fast",
  radius: "8px",
};

export default function App() {
  return (
    <ErrorBoundary>
      <SkulletProvider mode="light" reveal="smart" theme={SKULLET_THEME}>
        <LanguageProvider>
          <ToastProvider>
            <AuthProvider>
              <DataProvider>
                <BrowserRouter>
                  <AppRoutes />
                </BrowserRouter>
              </DataProvider>
            </AuthProvider>
          </ToastProvider>
        </LanguageProvider>
      </SkulletProvider>
    </ErrorBoundary>
  );
}
