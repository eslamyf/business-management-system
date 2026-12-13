import { Suspense, lazy, useCallback, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import Navbar from "./components/Navbar";
import ErrorBoundary from "./components/ErrorBoundary";
import ProtectedRoute from "./components/ProtectedRoute";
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

const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const CustomerPortal = lazy(() => import("./pages/CustomerPortal"));
const Customers = lazy(() => import("./pages/Customers"));
const Products = lazy(() => import("./pages/Products"));
const Sales = lazy(() => import("./pages/Sales"));
const Purchases = lazy(() => import("./pages/Purchases"));
const Returns = lazy(() => import("./pages/Returns"));
const Accounting = lazy(() => import("./pages/Accounting"));
const GeneralLedger = lazy(() => import("./pages/GeneralLedger"));
const Treasury = lazy(() => import("./pages/Treasury"));
const SalesErp = lazy(() => import("./pages/SalesErp"));
const TaxEta = lazy(() => import("./pages/TaxEta"));
const PurchasingErp = lazy(() => import("./pages/PurchasingErp"));
const FinancialReports = lazy(() => import("./pages/FinancialReports"));
const HrPayroll = lazy(() => import("./pages/HrPayroll"));
const AssetsAndProjects = lazy(() => import("./pages/AssetsAndProjects"));
const CrmAndDesigner = lazy(() => import("./pages/CrmAndDesigner"));
const Expenses = lazy(() => import("./pages/Expenses"));
const StockMovements = lazy(() => import("./pages/StockMovements"));
const Settings = lazy(() => import("./pages/Settings"));
const MasterData = lazy(() => import("./pages/MasterData"));
const PosWorkspace = lazy(() => import("./pages/PosWorkspace"));

function PageLoadingFallback({ isArabic }) {
  return (
    <div className="fullpage-loader" role="status" aria-live="polite">
      <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
      <span>{isArabic ? "جاري تحميل الصفحة..." : "Loading page..."}</span>
    </div>
  );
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
                  <Route path="/sales" element={<Sales />} />
                  <Route path="/purchases" element={<Purchases />} />
                  <Route path="/returns" element={<Returns />} />
                  <Route path="/stock-movements" element={<StockMovements />} />
                  <Route path="/expenses" element={<Expenses />} />
                  <Route path="/accounting" element={<Accounting />} />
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
        <Route path="/register" element={<Register />} />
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

export default function App() {
  return (
    <ErrorBoundary>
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
    </ErrorBoundary>
  );
}
