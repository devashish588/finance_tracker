import { jsPDF } from "jspdf"
import "jspdf-autotable"
import * as XLSX from "xlsx"
import { formatCurrency, formatDate } from "@/lib/utils"

// Report types
export type ReportType = "summary" | "category" | "trend" | "budget" | "custom"
export type ReportFormat = "pdf" | "excel" | "csv"
export type DateRange = "7days" | "30days" | "90days" | "thisMonth" | "lastMonth" | "thisYear" | "lastYear" | "custom"

export interface ReportParams {
  type: ReportType
  format: ReportFormat
  dateRange: DateRange
  startDate?: string
  endDate?: string
  categories?: string[]
  includeIncome?: boolean
  includeExpense?: boolean
  groupBy?: "day" | "week" | "month" | "category"
}

export interface ReportData {
  summary: {
    totalIncome: number
    totalExpenses: number
    netSavings: number
    transactionCount: number
    startDate: string
    endDate: string
  }
  categoryBreakdown: {
    category: string
    amount: number
    percentage: number
    transactionCount: number
  }[]
  transactions: any[]
  budgetStatus?: {
    category: string
    limit: number
    spent: number
    remaining: number
    percentage: number
  }[]
  trends?: {
    period: string
    income: number
    expense: number
    savings: number
  }[]
}

// Get date range based on selection
export function getDateRangeFromSelection(
  selection: DateRange,
  customStart?: string,
  customEnd?: string,
): { startDate: string; endDate: string } {
  const today = new Date()
  let startDate: Date
  let endDate = new Date(today)

  // Set time to end of day for the end date
  endDate.setHours(23, 59, 59, 999)

  switch (selection) {
    case "7days":
      startDate = new Date(today)
      startDate.setDate(today.getDate() - 7)
      break
    case "30days":
      startDate = new Date(today)
      startDate.setDate(today.getDate() - 30)
      break
    case "90days":
      startDate = new Date(today)
      startDate.setDate(today.getDate() - 90)
      break
    case "thisMonth":
      startDate = new Date(today.getFullYear(), today.getMonth(), 1)
      break
    case "lastMonth":
      startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1)
      endDate = new Date(today.getFullYear(), today.getMonth(), 0)
      break
    case "thisYear":
      startDate = new Date(today.getFullYear(), 0, 1)
      break
    case "lastYear":
      startDate = new Date(today.getFullYear() - 1, 0, 1)
      endDate = new Date(today.getFullYear(), 0, 0)
      break
    case "custom":
      if (!customStart || !customEnd) {
        throw new Error("Custom date range requires start and end dates")
      }
      startDate = new Date(customStart)
      endDate = new Date(customEnd)
      endDate.setHours(23, 59, 59, 999)
      break
    default:
      startDate = new Date(today)
      startDate.setDate(today.getDate() - 30)
  }

  // Set time to start of day for the start date
  startDate.setHours(0, 0, 0, 0)

  return {
    startDate: startDate.toISOString().split("T")[0],
    endDate: endDate.toISOString().split("T")[0],
  }
}

// Generate PDF report
export function generatePDFReport(data: ReportData, params: ReportParams): string {
  const doc = new jsPDF()

  // Add title
  doc.setFontSize(18)
  doc.text("Financial Report", 14, 22)

  // Add report info
  doc.setFontSize(11)
  doc.text(`Period: ${formatDate(data.summary.startDate)} to ${formatDate(data.summary.endDate)}`, 14, 30)
  doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 14, 36)

  // Add summary section
  doc.setFontSize(14)
  doc.text("Summary", 14, 45)

  const summaryData = [
    ["Total Income", formatCurrency(data.summary.totalIncome)],
    ["Total Expenses", formatCurrency(data.summary.totalExpenses)],
    ["Net Savings", formatCurrency(data.summary.netSavings)],
    ["Transaction Count", data.summary.transactionCount.toString()],
  ]

  doc.autoTable({
    startY: 50,
    head: [["Metric", "Value"]],
    body: summaryData,
    theme: "grid",
    headStyles: { fillColor: [41, 128, 185] },
  })

  // Add category breakdown
  const finalY = (doc as any).lastAutoTable.finalY + 15
  doc.setFontSize(14)
  doc.text("Category Breakdown", 14, finalY)

  const categoryData = data.categoryBreakdown.map((cat) => [
    cat.category,
    formatCurrency(cat.amount),
    `${cat.percentage.toFixed(1)}%`,
    cat.transactionCount.toString(),
  ])

  doc.autoTable({
    startY: finalY + 5,
    head: [["Category", "Amount", "Percentage", "Transactions"]],
    body: categoryData,
    theme: "grid",
    headStyles: { fillColor: [41, 128, 185] },
  })

  // Add budget status if available
  if (data.budgetStatus && data.budgetStatus.length > 0) {
    const budgetY = (doc as any).lastAutoTable.finalY + 15
    doc.setFontSize(14)
    doc.text("Budget Status", 14, budgetY)

    const budgetData = data.budgetStatus.map((budget) => [
      budget.category,
      formatCurrency(budget.limit),
      formatCurrency(budget.spent),
      formatCurrency(budget.remaining),
      `${budget.percentage.toFixed(1)}%`,
    ])

    doc.autoTable({
      startY: budgetY + 5,
      head: [["Category", "Budget", "Spent", "Remaining", "Percentage"]],
      body: budgetData,
      theme: "grid",
      headStyles: { fillColor: [41, 128, 185] },
    })
  }

  // Add trends if available
  if (data.trends && data.trends.length > 0) {
    // Check if we need to add a new page
    if ((doc as any).lastAutoTable.finalY > 200) {
      doc.addPage()
      doc.setFontSize(14)
      doc.text("Spending Trends", 14, 20)

      const trendsData = data.trends.map((trend) => [
        trend.period,
        formatCurrency(trend.income),
        formatCurrency(trend.expense),
        formatCurrency(trend.savings),
      ])

      doc.autoTable({
        startY: 25,
        head: [["Period", "Income", "Expenses", "Savings"]],
        body: trendsData,
        theme: "grid",
        headStyles: { fillColor: [41, 128, 185] },
      })
    } else {
      const trendsY = (doc as any).lastAutoTable.finalY + 15
      doc.setFontSize(14)
      doc.text("Spending Trends", 14, trendsY)

      const trendsData = data.trends.map((trend) => [
        trend.period,
        formatCurrency(trend.income),
        formatCurrency(trend.expense),
        formatCurrency(trend.savings),
      ])

      doc.autoTable({
        startY: trendsY + 5,
        head: [["Period", "Income", "Expenses", "Savings"]],
        body: trendsData,
        theme: "grid",
        headStyles: { fillColor: [41, 128, 185] },
      })
    }
  }

  // Save the PDF
  const filename = `financial_report_${new Date().toISOString().split("T")[0]}.pdf`
  doc.save(filename)
  return filename
}

// Generate Excel report
export function generateExcelReport(data: ReportData, params: ReportParams): string {
  const wb = XLSX.utils.book_new()

  // Summary sheet
  const summaryData = [
    ["Financial Report"],
    [`Period: ${formatDate(data.summary.startDate)} to ${formatDate(data.summary.endDate)}`],
    [`Generated on: ${new Date().toLocaleDateString()}`],
    [],
    ["Summary"],
    ["Metric", "Value"],
    ["Total Income", data.summary.totalIncome],
    ["Total Expenses", data.summary.totalExpenses],
    ["Net Savings", data.summary.netSavings],
    ["Transaction Count", data.summary.transactionCount],
  ]

  const summaryWS = XLSX.utils.aoa_to_sheet(summaryData)
  XLSX.utils.book_append_sheet(wb, summaryWS, "Summary")

  // Category breakdown sheet
  const categoryHeaders = [["Category", "Amount", "Percentage", "Transaction Count"]]
  const categoryData = data.categoryBreakdown.map((cat) => [
    cat.category,
    cat.amount,
    cat.percentage / 100,
    cat.transactionCount,
  ])

  const categoryWS = XLSX.utils.aoa_to_sheet([...categoryHeaders, ...categoryData])
  XLSX.utils.book_append_sheet(wb, categoryWS, "Categories")

  // Transactions sheet
  if (data.transactions.length > 0) {
    const transactionWS = XLSX.utils.json_to_sheet(data.transactions)
    XLSX.utils.book_append_sheet(wb, transactionWS, "Transactions")
  }

  // Budget status sheet
  if (data.budgetStatus && data.budgetStatus.length > 0) {
    const budgetHeaders = [["Category", "Budget", "Spent", "Remaining", "Percentage"]]
    const budgetData = data.budgetStatus.map((budget) => [
      budget.category,
      budget.limit,
      budget.spent,
      budget.remaining,
      budget.percentage / 100,
    ])

    const budgetWS = XLSX.utils.aoa_to_sheet([...budgetHeaders, ...budgetData])
    XLSX.utils.book_append_sheet(wb, budgetWS, "Budget Status")
  }

  // Trends sheet
  if (data.trends && data.trends.length > 0) {
    const trendHeaders = [["Period", "Income", "Expenses", "Savings"]]
    const trendData = data.trends.map((trend) => [trend.period, trend.income, trend.expense, trend.savings])

    const trendWS = XLSX.utils.aoa_to_sheet([...trendHeaders, ...trendData])
    XLSX.utils.book_append_sheet(wb, trendWS, "Trends")
  }

  // Save the Excel file
  const filename = `financial_report_${new Date().toISOString().split("T")[0]}.xlsx`
  XLSX.writeFile(wb, filename)
  return filename
}

// Generate CSV report
export function generateCSVReport(data: ReportData, params: ReportParams): string {
  // For CSV, we'll just export the transactions with some summary data
  const transactions = data.transactions.map((t) => ({
    ...t,
    date: formatDate(t.date),
  }))

  const ws = XLSX.utils.json_to_sheet(transactions)
  const csv = XLSX.utils.sheet_to_csv(ws)

  // Create download link
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  const filename = `financial_transactions_${new Date().toISOString().split("T")[0]}.csv`
  link.setAttribute("download", filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  return filename
}

// Prepare report data from transactions and budgets
export async function prepareReportData(
  transactions: any[],
  budgets: any[],
  params: ReportParams,
): Promise<ReportData> {
  // Filter transactions by date range
  const { startDate, endDate } = getDateRangeFromSelection(params.dateRange, params.startDate, params.endDate)

  const filteredTransactions = transactions.filter(
    (t) =>
      t.date >= startDate &&
      t.date <= endDate &&
      ((params.includeIncome && t.type === "income") || (params.includeExpense && t.type === "expense")),
  )

  // Filter by categories if specified
  const categoryFilteredTransactions =
    params.categories && params.categories.length > 0
      ? filteredTransactions.filter((t) => params.categories.includes(t.category))
      : filteredTransactions

  // Calculate summary data
  const totalIncome = categoryFilteredTransactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const totalExpenses = categoryFilteredTransactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const netSavings = totalIncome - totalExpenses

  // Calculate category breakdown
  const categoryMap = new Map()

  categoryFilteredTransactions.forEach((t) => {
    if (!categoryMap.has(t.category)) {
      categoryMap.set(t.category, {
        amount: 0,
        transactionCount: 0,
      })
    }

    const categoryData = categoryMap.get(t.category)
    if (t.type === "expense") {
      categoryData.amount += Number(t.amount)
    }
    categoryData.transactionCount++

    categoryMap.set(t.category, categoryData)
  })

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, data]) => ({
      category,
      amount: data.amount,
      percentage: totalExpenses > 0 ? (data.amount / totalExpenses) * 100 : 0,
      transactionCount: data.transactionCount,
    }))
    .sort((a, b) => b.amount - a.amount)

  // Calculate budget status
  const budgetStatus = budgets.map((budget) => {
    const spent = categoryFilteredTransactions
      .filter((t) => t.type === "expense" && t.category === budget.category)
      .reduce((sum, t) => sum + Number(t.amount), 0)

    return {
      category: budget.category,
      limit: Number(budget.limit),
      spent,
      remaining: Number(budget.limit) - spent,
      percentage: Number(budget.limit) > 0 ? (spent / Number(budget.limit)) * 100 : 0,
    }
  })

  // Calculate trends based on groupBy parameter
  let trends = []

  if (params.groupBy) {
    const trendMap = new Map()

    categoryFilteredTransactions.forEach((t) => {
      let period
      const date = new Date(t.date)

      switch (params.groupBy) {
        case "day":
          period = t.date
          break
        case "week":
          const weekNumber = getWeekNumber(date)
          period = `Week ${weekNumber}, ${date.getFullYear()}`
          break
        case "month":
          period = `${date.toLocaleString("default", { month: "short" })} ${date.getFullYear()}`
          break
        default:
          period = t.category
      }

      if (!trendMap.has(period)) {
        trendMap.set(period, {
          income: 0,
          expense: 0,
          savings: 0,
        })
      }

      const trendData = trendMap.get(period)
      if (t.type === "income") {
        trendData.income += Number(t.amount)
      } else {
        trendData.expense += Number(t.amount)
      }
      trendData.savings = trendData.income - trendData.expense

      trendMap.set(period, trendData)
    })

    trends = Array.from(trendMap.entries()).map(([period, data]) => ({
      period,
      income: data.income,
      expense: data.expense,
      savings: data.savings,
    }))

    // Sort trends by period
    if (params.groupBy === "day") {
      trends.sort((a, b) => a.period.localeCompare(b.period))
    } else if (params.groupBy === "week") {
      trends.sort((a, b) => {
        const aWeek = Number.parseInt(a.period.split(" ")[1])
        const bWeek = Number.parseInt(b.period.split(" ")[1])
        const aYear = Number.parseInt(a.period.split(", ")[1])
        const bYear = Number.parseInt(b.period.split(", ")[1])

        if (aYear !== bYear) return aYear - bYear
        return aWeek - bWeek
      })
    } else if (params.groupBy === "month") {
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

      trends.sort((a, b) => {
        const aMonth = months.indexOf(a.period.split(" ")[0])
        const bMonth = months.indexOf(b.period.split(" ")[0])
        const aYear = Number.parseInt(a.period.split(" ")[1])
        const bYear = Number.parseInt(b.period.split(" ")[1])

        if (aYear !== bYear) return aYear - bYear
        return aMonth - bMonth
      })
    }
  }

  return {
    summary: {
      totalIncome,
      totalExpenses,
      netSavings,
      transactionCount: categoryFilteredTransactions.length,
      startDate,
      endDate,
    },
    categoryBreakdown,
    transactions: categoryFilteredTransactions,
    budgetStatus,
    trends,
  }
}

// Helper function to get week number
function getWeekNumber(date: Date): number {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + 4 - (d.getDay() || 7))
  const yearStart = new Date(d.getFullYear(), 0, 1)
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

// Helper function to detect spending anomalies
export function detectAnomalies(transactions: any[], threshold = 1.5): any[] {
  // Group transactions by category
  const categoryMap = new Map()

  transactions
    .filter((t) => t.type === "expense")
    .forEach((t) => {
      if (!categoryMap.has(t.category)) {
        categoryMap.set(t.category, [])
      }

      categoryMap.get(t.category).push({
        ...t,
        amount: Number(t.amount),
      })
    })

  const anomalies = []

  // For each category, detect transactions that are significantly higher than the average
  categoryMap.forEach((transactions, category) => {
    if (transactions.length < 3) return // Need at least 3 transactions to detect anomalies

    const amounts = transactions.map((t) => t.amount)
    const average = amounts.reduce((sum, amount) => sum + amount, 0) / amounts.length
    const stdDev = Math.sqrt(amounts.reduce((sum, amount) => sum + Math.pow(amount - average, 2), 0) / amounts.length)

    transactions.forEach((t) => {
      const zScore = (t.amount - average) / (stdDev || 1) // Avoid division by zero

      if (zScore > threshold) {
        anomalies.push({
          ...t,
          average,
          deviation: zScore,
          percentAboveAverage: ((t.amount - average) / average) * 100,
        })
      }
    })
  })

  return anomalies.sort((a, b) => b.deviation - a.deviation)
}
