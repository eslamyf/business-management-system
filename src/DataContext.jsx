
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

const DataContext = createContext(null);

const STORAGE_KEY = "nexora-data";

const initialCustomers = [
  {
    id: 1,
    name: "Ahmed Mohamed",
    email: "ahmed@gmail.com",
    phone: "01012345678",
    address: "",
    orders: 12,
    status: "Active",
  },
  {
    id: 2,
    name: "Sara Ali",
    email: "sara@gmail.com",
    phone: "01123456789",
    address: "",
    orders: 8,
    status: "Active",
  },
  {
    id: 3,
    name: "Omar Hassan",
    email: "omar@gmail.com",
    phone: "01234567890",
    address: "",
    orders: 3,
    status: "Inactive",
  },
  {
    id: 4,
    name: "Mona Ibrahim",
    email: "mona@gmail.com",
    phone: "01512345678",
    address: "",
    orders: 15,
    status: "Active",
  },
];

const defaultData = {
  customers: initialCustomers,
  products: [],
  sales: [],
  purchases: [],
  expenses: [],
  stockMovements: [],
  returns: [],
  transactions: [],
};

function loadData() {
  try {
    const savedData = localStorage.getItem(STORAGE_KEY);

    if (!savedData) {
      return defaultData;
    }

    const parsed = JSON.parse(savedData);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return defaultData;
    }

    return {
      customers: Array.isArray(parsed.customers)
        ? parsed.customers
        : initialCustomers,
      products: Array.isArray(parsed.products) ? parsed.products : [],
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      purchases: Array.isArray(parsed.purchases) ? parsed.purchases : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      stockMovements: Array.isArray(parsed.stockMovements)
        ? parsed.stockMovements
        : [],
      returns: Array.isArray(parsed.returns) ? parsed.returns : [],
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions
        : [],
    };
  } catch (error) {
    console.error("Error loading NEXORA data:", error);
    return defaultData;
  }
}

export function DataProvider({ children }) {
  const [data, setData] = useState(loadData);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error("Error saving NEXORA data:", error);
    }
  }, [data]);

  const createSetter = useCallback(
    (key) => (value) => {
      setData((current) => ({
        ...current,
        [key]:
          typeof value === "function"
            ? value(current[key])
            : value,
      }));
    },
    []
  );

  const value = {
    customers: data.customers,
    setCustomers: createSetter("customers"),

    products: data.products,
    setProducts: createSetter("products"),

    sales: data.sales,
    setSales: createSetter("sales"),

    purchases: data.purchases,
    setPurchases: createSetter("purchases"),

    expenses: data.expenses,
    setExpenses: createSetter("expenses"),

    stockMovements: data.stockMovements,
    setStockMovements: createSetter("stockMovements"),

    returns: data.returns,
    setReturns: createSetter("returns"),

    transactions: data.transactions,
    setTransactions: createSetter("transactions"),
  };

  return (
    <DataContext.Provider value={value}>
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const context = useContext(DataContext);

  if (!context) {
    throw new Error("useData must be used inside DataProvider");
  }

  return context;
}
