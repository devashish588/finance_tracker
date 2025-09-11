// Available currencies
export const currencies = [
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen" },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar" },
  { code: "CNY", symbol: "¥", name: "Chinese Yuan" },
]

// Get currency symbol from code
export function getCurrencySymbol(code: string): string {
  const currency = currencies.find((c) => c.code === code)
  return currency ? currency.symbol : "₹"
}

// Get user's preferred currency from localStorage
export function getUserCurrency(): string {
  if (typeof window !== "undefined") {
    return localStorage.getItem("finance_tracker_currency") || "INR"
  }
  return "INR"
}

// Set user's preferred currency in localStorage
export function setUserCurrency(code: string): void {
  if (typeof window !== "undefined") {
    localStorage.setItem("finance_tracker_currency", code)
  }
}
