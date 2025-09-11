"use client"

import { useState } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChartContainer, BarChart, LineChart } from "@/components/ui/chart"
import { formatCurrency } from "@/lib/utils"

export function IncomeExpenseChart({ transactions }) {
  const [period, setPeriod] = useState("6months")
  const [chartType, setChartType] = useState("bar")

  // Process transactions to get monthly data
  const getChartData = () => {
    if (!transactions.length) return []

    const today = new Date()
    let monthsToShow = 6

    if (period === "3months") monthsToShow = 3
    else if (period === "12months") monthsToShow = 12

    // Create array of last N months
    const months = Array.from({ length: monthsToShow }, (_, i) => {
      const date = new Date(today.getFullYear(), today.getMonth() - i, 1)
      return {
        month: date.toLocaleString("default", { month: "short" }),
        year: date.getFullYear(),
        monthIndex: date.getMonth(),
        fullYear: date.getFullYear(),
        income: 0,
        expense: 0,
      }
    }).reverse()

    // Group transactions by month
    transactions.forEach((transaction) => {
      const txDate = new Date(transaction.date)
      const monthIndex = months.findIndex(
        (m) => m.monthIndex === txDate.getMonth() && m.fullYear === txDate.getFullYear(),
      )

      if (monthIndex >= 0) {
        if (transaction.type === "income") {
          months[monthIndex].income += Number(transaction.amount)
        } else {
          months[monthIndex].expense += Number(transaction.amount)
        }
      }
    })

    // Format for chart display
    return months.map((m) => ({
      name: `${m.month} ${m.year}`,
      income: m.income,
      expense: m.expense,
      savings: m.income - m.expense,
    }))
  }

  const chartData = getChartData()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="Time period" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="3months">Last 3 Months</SelectItem>
              <SelectItem value="6months">Last 6 Months</SelectItem>
              <SelectItem value="12months">Last 12 Months</SelectItem>
            </SelectContent>
          </Select>

          <Select value={chartType} onValueChange={setChartType}>
            <SelectTrigger className="w-[120px]">
              <SelectValue placeholder="Chart type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="bar">Bar Chart</SelectItem>
              <SelectItem value="line">Line Chart</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-4 text-sm">
          <div className="flex items-center gap-1">
            <div className="h-3 w-3 rounded-full bg-green-500"></div>
            <span>Income</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-3 w-3 rounded-full bg-red-500"></div>
            <span>Expense</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-3 w-3 rounded-full bg-blue-500"></div>
            <span>Savings</span>
          </div>
        </div>
      </div>

      <div className="h-80">
        {chartData.length > 0 ? (
          <ChartContainer className="h-full w-full">
            {chartType === "bar" ? (
              <BarChart
                data={chartData}
                index="name"
                categories={["income", "expense", "savings"]}
                colors={["#22c55e", "#ef4444", "#3b82f6"]}
                valueFormatter={(value) => formatCurrency(value)}
                showLegend={false}
                showXAxis
                showYAxis
                showGridLines
              />
            ) : (
              <LineChart
                data={chartData}
                index="name"
                categories={["income", "expense", "savings"]}
                colors={["#22c55e", "#ef4444", "#3b82f6"]}
                valueFormatter={(value) => formatCurrency(value)}
                showLegend={false}
                showXAxis
                showYAxis
                showGridLines
              />
            )}
          </ChartContainer>
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="text-muted-foreground">No transaction data available</p>
          </div>
        )}
      </div>
    </div>
  )
}
