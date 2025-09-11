"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChartContainer, ChartTooltip, PieChart } from "@/components/ui/chart"
import { formatCurrency } from "@/lib/utils"

// Transaction categories
const categories = [
  { value: "food", label: "Food & Dining" },
  { value: "transportation", label: "Transportation" },
  { value: "housing", label: "Housing & Utilities" },
  { value: "entertainment", label: "Entertainment" },
  { value: "shopping", label: "Shopping" },
  { value: "healthcare", label: "Healthcare" },
  { value: "education", label: "Education" },
  { value: "personal", label: "Personal Care" },
  { value: "travel", label: "Travel" },
  { value: "other", label: "Other" },
]

export function CategoryChart({ transactions }) {
  const [chartData, setChartData] = useState([])
  const [period, setPeriod] = useState("all")

  useEffect(() => {
    if (transactions.length > 0) {
      generateChartData(period)
    }
  }, [transactions, period])

  const generateChartData = (selectedPeriod) => {
    // Filter only expense transactions
    let expenses = transactions.filter((t) => t.type === "expense")

    if (expenses.length === 0) {
      setChartData([])
      return
    }

    // Apply date filtering based on selected period
    if (selectedPeriod !== "all") {
      const today = new Date()
      let startDate

      if (selectedPeriod === "month") {
        startDate = new Date(today.getFullYear(), today.getMonth(), 1)
      } else if (selectedPeriod === "quarter") {
        const quarter = Math.floor(today.getMonth() / 3)
        startDate = new Date(today.getFullYear(), quarter * 3, 1)
      } else if (selectedPeriod === "year") {
        startDate = new Date(today.getFullYear(), 0, 1)
      }

      expenses = expenses.filter((t) => new Date(t.date) >= startDate)
    }

    // Group by category
    const categoryMap = new Map()

    expenses.forEach((expense) => {
      if (categoryMap.has(expense.category)) {
        categoryMap.set(expense.category, categoryMap.get(expense.category) + Number(expense.amount))
      } else {
        categoryMap.set(expense.category, Number(expense.amount))
      }
    })

    // Convert map to array
    const data = Array.from(categoryMap.entries())
      .map(([key, value]) => ({
        name: categories.find((c) => c.value === key)?.label || key,
        value,
        id: key,
      }))
      .sort((a, b) => b.value - a.value)

    setChartData(data)
  }

  if (transactions.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-muted-foreground">No transaction data available</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Select period" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Time</SelectItem>
            <SelectItem value="month">This Month</SelectItem>
            <SelectItem value="quarter">This Quarter</SelectItem>
            <SelectItem value="year">This Year</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {chartData.length > 0 ? (
        <ChartContainer className="aspect-[4/3] h-full w-full">
          <PieChart
            data={chartData}
            index="name"
            valueFormatter={(value) => formatCurrency(value)}
            category="value"
            showAnimation
            showTooltip
            showLegend
          />
          <ChartTooltip
            content={({ payload }) => {
              if (!payload?.length) return null

              return (
                <Card className="border-primary/20 p-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">{payload[0].name}</span>
                    <span className="font-bold text-primary">{formatCurrency(payload[0].value)}</span>
                  </div>
                </Card>
              )
            }}
          />
        </ChartContainer>
      ) : (
        <div className="flex h-64 items-center justify-center">
          <p className="text-muted-foreground">No data available for the selected period</p>
        </div>
      )}
    </div>
  )
}
