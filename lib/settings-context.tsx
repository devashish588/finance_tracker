"use client"

import { createContext, useContext, useState, useEffect, type ReactNode } from "react"

// Define available currencies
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

// Define available languages
export const languages = [
  { code: "en-US", name: "English (US)" },
  { code: "en-IN", name: "English (India)" },
  { code: "es-ES", name: "Spanish" },
  { code: "fr-FR", name: "French" },
  { code: "de-DE", name: "German" },
  { code: "ja-JP", name: "Japanese" },
  { code: "zh-CN", name: "Chinese (Simplified)" },
  { code: "hi-IN", name: "Hindi" },
]

type SettingsContextType = {
  currency: string
  setCurrency: (currency: string) => void
  currencySymbol: string
  language: string
  setLanguage: (language: string) => void
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrency] = useState("INR")
  const [language, setLanguage] = useState("en-US")

  // Get currency symbol based on currency code
  const currencySymbol = currencies.find((c) => c.code === currency)?.symbol || "₹"

  // Load settings from localStorage on mount
  useEffect(() => {
    const savedCurrency = localStorage.getItem("finance_tracker_currency")
    const savedLanguage = localStorage.getItem("finance_tracker_language")

    if (savedCurrency) setCurrency(savedCurrency)
    if (savedLanguage) setLanguage(savedLanguage)
  }, [])

  // Save settings to localStorage when they change
  useEffect(() => {
    localStorage.setItem("finance_tracker_currency", currency)
    localStorage.setItem("finance_tracker_language", language)
  }, [currency, language])

  return (
    <SettingsContext.Provider value={{ currency, setCurrency, currencySymbol, language, setLanguage }}>
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings() {
  const context = useContext(SettingsContext)
  if (context === undefined) {
    throw new Error("useSettings must be used within a SettingsProvider")
  }
  return context
}
