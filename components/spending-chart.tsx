"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChartContainer, ChartTooltip, LineChart } from "@/components/ui/chart"
import { formatCurrency } from "@/lib/utils"

export function SpendingChart({ transactions }) {
  const [chartData, setChartData] = useState([])
  const [period, setPeriod] = useState("monthly")

  useEffect(() => {
    if (transactions.length > 0) {
      generateChartData(period)
    }
  }, [transactions, period])

  const generateChartData = (selectedPeriod) => {
    // Filter only expense transactions
    const expenses = transactions.filter((t) => t.type === "expense")

    if (expenses.length === 0) {
      setChartData([])
      return
    }

    let data = []

    if (selectedPeriod === "weekly") {
      // Group by week
      const weekMap = new Map()

      expenses.forEach((expense) => {
        const date = new Date(expense.date)
        const year = date.getFullYear()
        const weekNumber = getWeekNumber(date)
        const weekKey = `${year}-W${weekNumber}`

        if (weekMap.has(weekKey)) {
          weekMap.set(weekKey, weekMap.get(weekKey) + Number(expense.amount))
        } else {
          weekMap.set(weekKey, Number(expense.amount))
        }
      })

      // Convert map to array and sort by date
      data = Array.from(weekMap.entries())
        .map(([key, value]) => ({ name: key, value }))
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(-12) // Last 12 weeks
    } else if (selectedPeriod === "monthly") {
      // Group by month
      const monthMap = new Map()

      expenses.forEach((expense) => {
        const date = new Date(expense.date)
        const year = date.getFullYear()
        const month = date.getMonth() + 1
        const monthKey = `${year}-${month.toString().padStart(2, "0")}`

        if (monthMap.has(monthKey)) {
          monthMap.set(monthKey, monthMap.get(monthKey) + Number(expense.amount))
        } else {
          monthMap.set(monthKey, Number(expense.amount))
        }
      })

      // Convert map to array and sort by date
      data = Array.from(monthMap.entries())
        .map(([key, value]) => {
          const [year, month] = key.split("-")
          const date = new Date(Number.parseInt(year), Number.parseInt(month) - 1)
          return {
            name: date.toLocaleString("default", { month: "short", year: "numeric" }),
            value,
            rawDate: key,
          }
        })
        .sort((a, b) => a.rawDate.localeCompare(b.rawDate))
        .slice(-12) // Last 12 months
    } else {
      // Group by year
      const yearMap = new Map()

      expenses.forEach((expense) => {
        const date = new Date(expense.date)
        const year = date.getFullYear()

        if (yearMap.has(year)) {
          yearMap.set(year, yearMap.get(year) + Number(expense.amount))
        } else {
          yearMap.set(year, Number(expense.amount))
        }
      })

      // Convert map to array and sort by year
      data = Array.from(yearMap.entries())
        .map(([key, value]) => ({ name: key.toString(), value }))
        .sort((a, b) => a.name.localeCompare(b.name))
    }

    setChartData(data)
  }

  // Helper function to get week number
  const getWeekNumber = (date) => {
    const d = new Date(date)
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() + 4 - (d.getDay() || 7))
    const yearStart = new Date(d.getFullYear(), 0, 1)
    return Math.ceil(((d - yearStart) / 86400000 + 1) / 7)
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
            <SelectItem value="weekly">Weekly</SelectItem>
            <SelectItem value="monthly">Monthly</SelectItem>
            <SelectItem value="yearly">Yearly</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {chartData.length > 0 ? (
        <ChartContainer className="aspect-[4/3] h-full w-full">
          <LineChart
            data={chartData}
            index="name"
            categories={["value"]}
            colors={["#2563eb"]}
            valueFormatter={(value) => formatCurrency(value)}
            showLegend={false}
            showXAxis
            showYAxis
            showGridLines
          />
          <ChartTooltip
            content={({ payload }) => {
              if (!payload?.length) return null

              return (
                <Card className="border-primary/20 p-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">{payload[0].payload.name}</span>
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
