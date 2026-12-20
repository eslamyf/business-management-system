import { useCallback, useEffect, useMemo, useState } from "react";
import API from "./api/axios";
import { DataContext, useData } from "./context/dataContext";
import { useAuth } from "./context/authContext";
import { logFirstRenderAfterData } from "./utils/perfLogger";

// eslint-disable-next-line react-refresh/only-export-components
export { useData };

// Deduplicate concurrent bootstrap requests across remounts
let inFlightBootstrapPromise = null;

function fetchBootstrapShared() {
  if (!inFlightBootstrapPromise) {
    inFlightBootstrapPromise = API.get("/bootstrap")
      .then(({ data: payload }) => ({
        customers: Array.isArray(payload.customers) ? payload.customers : [],
        products: Array.isArray(payload.products) ? payload.products : [],
        sales: Array.isArray(payload.sales) ? payload.sales : [],
        purchases: Array.isArray(payload.purchases) ? payload.purchases : [],
        expenses: Array.isArray(payload.expenses) ? payload.expenses : [],
        stockMovements: Array.isArray(payload.stockMovements) ? payload.stockMovements : [],
        returns: Array.isArray(payload.returns) ? payload.returns : [],
        transactions: Array.isArray(payload.transactions) ? payload.transactions : [],
        settings: payload.settings || null,
      }))
      .finally(() => {
        inFlightBootstrapPromise = null;
      });
  }
  return inFlightBootstrapPromise;
}

const EMPTY_DATA = {
  customers: [],
  products: [],
  sales: [],
  purchases: [],
  expenses: [],
  stockMovements: [],
  returns: [],
  transactions: [],
  settings: null,
};

export function DataProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [data, setData] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchBootstrap = useCallback(async () => fetchBootstrapShared(), []);

  const refreshData = useCallback(async () => {
    if (!isAuthenticated) {
      setData(EMPTY_DATA);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const next = await fetchBootstrap();
      setData(next);
    } catch (err) {
      setError(err.message || "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, fetchBootstrap]);

  useEffect(() => {
    let active = true;

    if (!isAuthenticated) {
      return undefined;
    }

    fetchBootstrap()
      .then((next) => {
        if (active) {
          const readyAt = performance.now();
          setData(next);
          setError(null);
          logFirstRenderAfterData("bootstrap", readyAt);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Failed to load data");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, fetchBootstrap]);

  // Customers CRUD
  const createCustomer = useCallback(async (payload) => {
    const { data: res } = await API.post("/customers", payload);
    setData((prev) => ({ ...prev, customers: [res.customer, ...prev.customers] }));
    return res.customer;
  }, []);

  const updateCustomer = useCallback(async (id, payload) => {
    const { data: res } = await API.put(`/customers/${id}`, payload);
    setData((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === id ? res.customer : c)),
    }));
    return res.customer;
  }, []);

  const deleteCustomer = useCallback(async (id) => {
    await API.delete(`/customers/${id}`);
    setData((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== id),
    }));
  }, []);

  const getCustomerDetails = useCallback(async (id) => {
    const { data: res } = await API.get(`/customers/${id}`);
    return res;
  }, []);

  // Products CRUD
  const createProduct = useCallback(async (payload) => {
    const { data: res } = await API.post("/products", payload);
    setData((prev) => ({
      ...prev,
      products: [res.product, ...prev.products],
      stockMovements: res.movement
        ? [res.movement, ...prev.stockMovements]
        : prev.stockMovements,
    }));
    return res.product;
  }, []);

  const updateProduct = useCallback(async (id, payload) => {
    const { data: res } = await API.put(`/products/${id}`, payload);
    setData((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? res.product : p)),
      stockMovements: res.movement
        ? [res.movement, ...prev.stockMovements]
        : prev.stockMovements,
    }));
    return res.product;
  }, []);

  const deleteProduct = useCallback(async (id) => {
    await API.delete(`/products/${id}`);
    setData((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
  }, []);

  // Sales CRUD (refreshes full state to keep stock, movements, customer orders, and treasury 100% synced)
  const createSale = useCallback(
    async (payload) => {
      const { data: res } = await API.post("/sales", payload);
      await refreshData();
      return res.sale;
    },
    [refreshData]
  );

  const updateSale = useCallback(
    async (id, payload) => {
      const { data: res } = await API.put(`/sales/${id}`, payload);
      await refreshData();
      return res.sale;
    },
    [refreshData]
  );

  const deleteSale = useCallback(
    async (id) => {
      await API.delete(`/sales/${id}`);
      await refreshData();
    },
    [refreshData]
  );

  // Purchases CRUD
  const createPurchase = useCallback(
    async (payload) => {
      const { data: res } = await API.post("/purchases", payload);
      await refreshData();
      return res.purchase;
    },
    [refreshData]
  );

  const updatePurchase = useCallback(
    async (id, payload) => {
      const { data: res } = await API.put(`/purchases/${id}`, payload);
      await refreshData();
      return res.purchase;
    },
    [refreshData]
  );

  const deletePurchase = useCallback(
    async (id) => {
      await API.delete(`/purchases/${id}`);
      await refreshData();
    },
    [refreshData]
  );

  // Returns
  const createReturn = useCallback(
    async (payload) => {
      const { data: res } = await API.post("/returns", payload);
      await refreshData();
      return res.returnRecord;
    },
    [refreshData]
  );

  // Expenses CRUD
  const createExpense = useCallback(async (payload) => {
    const { data: res } = await API.post("/expenses", payload);
    setData((prev) => ({ ...prev, expenses: [res.expense, ...prev.expenses] }));
    return res.expense;
  }, []);

  const updateExpense = useCallback(async (id, payload) => {
    const { data: res } = await API.put(`/expenses/${id}`, payload);
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === id ? res.expense : e)),
    }));
    return res.expense;
  }, []);

  const deleteExpense = useCallback(async (id) => {
    await API.delete(`/expenses/${id}`);
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
  }, []);

  // Settings
  const updateSettings = useCallback(async (payload) => {
    const { data: res } = await API.put("/settings", payload);
    setData((prev) => ({ ...prev, settings: res.settings }));
    return res.settings;
  }, []);

  const value = useMemo(
    () => ({
      ...data,
      loading,
      error,
      refreshData,
      createCustomer,
      updateCustomer,
      deleteCustomer,
      getCustomerDetails,
      createProduct,
      updateProduct,
      deleteProduct,
      createSale,
      updateSale,
      deleteSale,
      createPurchase,
      updatePurchase,
      deletePurchase,
      createReturn,
      createExpense,
      updateExpense,
      deleteExpense,
      updateSettings,
    }),
    [
      data,
      loading,
      error,
      refreshData,
      createCustomer,
      updateCustomer,
      deleteCustomer,
      getCustomerDetails,
      createProduct,
      updateProduct,
      deleteProduct,
      createSale,
      updateSale,
      deleteSale,
      createPurchase,
      updatePurchase,
      deletePurchase,
      createReturn,
      createExpense,
      updateExpense,
      deleteExpense,
      updateSettings,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
