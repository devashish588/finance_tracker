import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"
import { getUserCurrency } from "./currency-utils"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Update the formatCurrency function to use the provided currency code
export function formatCurrency(amount: number, currencyCode?: string): string {
  // Use provided currency code or get from localStorage
  const currency = currencyCode || getUserCurrency()

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)
}

// Update the formatDate function to handle invalid date inputs
export function formatDate(dateString: string | null | undefined): string {
  if (!dateString) return "N/A"

  try {
    const date = new Date(dateString)

    // Check if date is valid
    if (isNaN(date.getTime())) {
      return "Invalid date"
    }

    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(date)
  } catch (error) {
    console.error("Error formatting date:", error)
    return "Invalid date"
  }
}

export function getMonthName(month: number): string {
  const date = new Date()
  date.setMonth(month)
  return date.toLocaleString("default", { month: "short" })
}

export function getCurrentMonthYear(): string {
  const date = new Date()
  return `${date.toLocaleString("default", { month: "long" })} ${date.getFullYear()}`
}

export function getDateRangeForPeriod(period: string): { start: Date; end: Date } {
  const today = new Date()
  let startDate: Date

  if (period === "week") {
    // Start of current week (Sunday)
    const day = today.getDay()
    startDate = new Date(today)
    startDate.setDate(today.getDate() - day)
    startDate.setHours(0, 0, 0, 0)
  } else if (period === "month") {
    // Start of current month
    startDate = new Date(today.getFullYear(), today.getMonth(), 1)
  } else if (period === "year") {
    // Start of current year
    startDate = new Date(today.getFullYear(), 0, 1)
  } else {
    // Default to all time (arbitrary past date)
    startDate = new Date(2000, 0, 1)
  }

  return {
    start: startDate,
    end: today,
  }
}

// Simplified version that uses the formatCurrency function
export function formatINR(amount: number): string {
  return formatCurrency(amount)
}
