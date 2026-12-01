import { useState } from "react";
import Sidebar from "./components/Sidebar";
import Navbar from "./components/Navbar";
import Dashboard from "./pages/Dashboard";
import Customers from "./pages/Customers";
import Products from "./pages/Products";
import Sales from "./pages/Sales";
import Purchases from "./pages/Purchases";
import Returns from "./pages/Returns";
import Accounting from "./pages/Accounting";
import Expenses from "./pages/Expenses";
import StockMovements from "./pages/StockMovements";
import { LanguageProvider, useLanguage } from "./LanguageContext";
import { DataProvider } from "./DataContext.jsx";
import "./App.css";

const pages = {
  dashboard: Dashboard,
  customers: Customers,
  products: Products,
  sales: Sales,
  purchases: Purchases,
  returns: Returns,
  stockMovements: StockMovements,
  expenses: Expenses,
  accounting: Accounting,
};

function AppContent() {
  const [activePage, setActivePage] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { language } = useLanguage();
  const ActivePage = pages[activePage] || Dashboard;

  const handleNavigate = (pageId) => {
    setActivePage(pageId);
    setSidebarOpen(false);
  };

  return (
    <div
      className={`app-layout ${sidebarOpen ? "sidebar-open" : ""}`}
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <Sidebar
        activePage={activePage}
        onNavigate={handleNavigate}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <main className="main-area">
        <Navbar onToggleSidebar={() => setSidebarOpen((prev) => !prev)} />
        <div className="page-content">
          <ActivePage />
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <DataProvider>
        <AppContent />
      </DataProvider>
    </LanguageProvider>
  );
}
