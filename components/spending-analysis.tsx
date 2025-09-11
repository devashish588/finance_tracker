"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { ChartContainer, LineChart, PieChart, BarChart } from "@/components/ui/chart"
import { initDB } from "@/lib/db"
import { formatCurrency, formatDate } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"
import { detectAnomalies, getDateRangeFromSelection } from "@/lib/reports-utils"
import { AlertCircle, ArrowUpRight, ArrowDownRight, TrendingUp } from "lucide-react"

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
  { value: "salary", label: "Salary" },
  { value: "investment", label: "Investment" },
  { value: "gift", label: "Gifts" },
  { value: "other", label: "Other" },
]

export default function SpendingAnalysis() {
  const [transactions, setTransactions] = useState([])
  const [budgets, setBudgets] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [dateRange, setDateRange] = useState("30days")
  const [customStartDate, setCustomStartDate] = useState("")
  const [customEndDate, setCustomEndDate] = useState("")
  const [selectedCategories, setSelectedCategories] = useState([])
  const [groupBy, setGroupBy] = useState("month")
  const [chartType, setChartType] = useState("line")
  const [anomalies, setAnomalies] = useState([])
  const [showAnomalies, setShowAnomalies] = useState(false)
  const [comparisonMode, setComparisonMode] = useState(false)
  const [comparisonDateRange, setComparisonDateRange] = useState("previousPeriod")
  const [trendData, setTrendData] = useState([])
  const [categoryData, setCategoryData] = useState([])
  const [comparisonData, setComparisonData] = useState([])
  const [summary, setSummary] = useState({
    totalIncome: 0,
    totalExpenses: 0,
    netSavings: 0,
    transactionCount: 0,
    startDate: "",
    endDate: "",
  })
  const [comparisonSummary, setComparisonSummary] = useState({
    totalIncome: 0,
    totalExpenses: 0,
    netSavings: 0,
    transactionCount: 0,
    startDate: "",
    endDate: "",
  })
  const { toast } = useToast()

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (transactions.length > 0) {
      analyzeData()
    }
  }, [
    transactions,
    dateRange,
    customStartDate,
    customEndDate,
    selectedCategories,
    groupBy,
    comparisonMode,
    comparisonDateRange,
  ])

  async function loadData() {
    try {
      setIsLoading(true)
      const db = await initDB()
      const transactionsData = await db.getAll("transactions")
      const budgetsData = await db.getAll("budgets")

      setTransactions(transactionsData)
      setBudgets(budgetsData)

      // Set default date for custom range (last 30 days)
      const today = new Date()
      const thirtyDaysAgo = new Date()
      thirtyDaysAgo.setDate(today.getDate() - 30)

      setCustomStartDate(thirtyDaysAgo.toISOString().split("T")[0])
      setCustomEndDate(today.toISOString().split("T")[0])

      setIsLoading(false)
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load data for analysis",
        variant: "destructive",
      })
      setIsLoading(false)
    }
  }

  function analyzeData() {
    try {
      // Get date range
      const { startDate, endDate } = getDateRangeFromSelection(dateRange, customStartDate, customEndDate)

      // Filter transactions by date range
      const filteredTransactions = transactions.filter((t) => t.date >= startDate && t.date <= endDate)

      // Filter by categories if selected
      const categoryFilteredTransactions =
        selectedCategories.length > 0
          ? filteredTransactions.filter((t) => selectedCategories.includes(t.category))
          : filteredTransactions

      // Calculate summary data
      const totalIncome = categoryFilteredTransactions
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + Number(t.amount), 0)

      const totalExpenses = categoryFilteredTransactions
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + Number(t.amount), 0)

      setSummary({
        totalIncome,
        totalExpenses,
        netSavings: totalIncome - totalExpenses,
        transactionCount: categoryFilteredTransactions.length,
        startDate,
        endDate,
      })

      // Generate trend data based on groupBy
      generateTrendData(categoryFilteredTransactions, groupBy)

      // Generate category breakdown
      generateCategoryData(categoryFilteredTransactions)

      // Detect spending anomalies
      const detectedAnomalies = detectAnomalies(categoryFilteredTransactions)
      setAnomalies(detectedAnomalies)

      // Generate comparison data if enabled
      if (comparisonMode) {
        generateComparisonData(startDate, endDate)
      }
    } catch (error) {
      console.error("Error analyzing data:", error)
      toast({
        title: "Analysis Error",
        description: "There was an error analyzing your financial data",
        variant: "destructive",
      })
    }
  }

  function generateTrendData(filteredTransactions, groupBy) {
    const trendMap = new Map()

    filteredTransactions.forEach((t) => {
      let period
      const date = new Date(t.date)

      switch (groupBy) {
        case "day":
          period = t.date
          break
        case "week":
          const weekNumber = getWeekNumber(date)
          period = `Week ${weekNumber}`
          break
        case "month":
          period = date.toLocaleString("default", { month: "short" })
          break
        case "year":
          period = date.getFullYear().toString()
          break
        default:
          period = t.date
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

    const trends = Array.from(trendMap.entries()).map(([period, data]) => ({
      name: period,
      income: data.income,
      expense: data.expense,
      savings: data.savings,
    }))

    // Sort trends by period
    if (groupBy === "day") {
      trends.sort((a, b) => a.name.localeCompare(b.name))
    } else if (groupBy === "week") {
      trends.sort((a, b) => {
        const aWeek = Number.parseInt(a.name.split(" ")[1])
        const bWeek = Number.parseInt(b.name.split(" ")[1])
        return aWeek - bWeek
      })
    } else if (groupBy === "month") {
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
      trends.sort((a, b) => months.indexOf(a.name) - months.indexOf(b.name))
    } else if (groupBy === "year") {
      trends.sort((a, b) => Number.parseInt(a.name) - Number.parseInt(b.name))
    }

    setTrendData(trends)
  }

  function generateCategoryData(filteredTransactions) {
    const categoryMap = new Map()

    // Only consider expenses for category breakdown
    filteredTransactions
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        if (!categoryMap.has(t.category)) {
          categoryMap.set(t.category, 0)
        }

        categoryMap.set(t.category, categoryMap.get(t.category) + Number(t.amount))
      })

    const totalExpenses = Array.from(categoryMap.values()).reduce((sum, amount) => sum + amount, 0)

    const categoryBreakdown = Array.from(categoryMap.entries())
      .map(([category, amount]) => ({
        name: getCategoryLabel(category),
        value: amount,
        percentage: totalExpenses > 0 ? (amount / totalExpenses) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value)

    setCategoryData(categoryBreakdown)
  }

  function generateComparisonData(currentStartDate, currentEndDate) {
    // Calculate comparison date range
    const currentStart = new Date(currentStartDate)
    const currentEnd = new Date(currentEndDate)
    const currentDuration = currentEnd.getTime() - currentStart.getTime()

    let comparisonStart, comparisonEnd

    if (comparisonDateRange === "previousPeriod") {
      // Previous period of same duration
      comparisonEnd = new Date(currentStart)
      comparisonEnd.setDate(comparisonEnd.getDate() - 1)

      comparisonStart = new Date(comparisonEnd)
      comparisonStart.setTime(comparisonEnd.getTime() - currentDuration)
    } else if (comparisonDateRange === "sameLastYear") {
      // Same period last year
      comparisonStart = new Date(currentStart)
      comparisonStart.setFullYear(comparisonStart.getFullYear() - 1)

      comparisonEnd = new Date(currentEnd)
      comparisonEnd.setFullYear(comparisonEnd.getFullYear() - 1)
    } else {
      // Default to previous period
      comparisonEnd = new Date(currentStart)
      comparisonEnd.setDate(comparisonEnd.getDate() - 1)

      comparisonStart = new Date(comparisonEnd)
      comparisonStart.setTime(comparisonEnd.getTime() - currentDuration)
    }

    const compStartStr = comparisonStart.toISOString().split("T")[0]
    const compEndStr = comparisonEnd.toISOString().split("T")[0]

    // Filter transactions for comparison period
    const comparisonTransactions = transactions.filter((t) => t.date >= compStartStr && t.date <= compEndStr)

    // Filter by categories if selected
    const categoryFilteredComparison =
      selectedCategories.length > 0
        ? comparisonTransactions.filter((t) => selectedCategories.includes(t.category))
        : comparisonTransactions

    // Calculate comparison summary
    const compIncome = categoryFilteredComparison
      .filter((t) => t.type === "income")
      .reduce((sum, t) => sum + Number(t.amount), 0)

    const compExpenses = categoryFilteredComparison
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + Number(t.amount), 0)

    setComparisonSummary({
      totalIncome: compIncome,
      totalExpenses: compExpenses,
      netSavings: compIncome - compExpenses,
      transactionCount: categoryFilteredComparison.length,
      startDate: compStartStr,
      endDate: compEndStr,
    })

    // Generate comparison trend data
    const compTrendMap = new Map()

    categoryFilteredComparison.forEach((t) => {
      let period
      const date = new Date(t.date)

      switch (groupBy) {
        case "day":
          // For day comparison, use relative day number (1, 2, 3, etc.)
          const dayDiff = Math.floor((date.getTime() - comparisonStart.getTime()) / (1000 * 60 * 60 * 24))
          period = `Day ${dayDiff + 1}`
          break
        case "week":
          const weekNumber = getWeekNumber(date)
          period = `Week ${weekNumber}`
          break
        case "month":
          period = date.toLocaleString("default", { month: "short" })
          break
        case "year":
          period = date.getFullYear().toString()
          break
        default:
          period = t.date
      }

      if (!compTrendMap.has(period)) {
        compTrendMap.set(period, {
          income: 0,
          expense: 0,
          savings: 0,
        })
      }

      const trendData = compTrendMap.get(period)
      if (t.type === "income") {
        trendData.income += Number(t.amount)
      } else {
        trendData.expense += Number(t.amount)
      }
      trendData.savings = trendData.income - trendData.expense

      compTrendMap.set(period, trendData)
    })

    const comparisonTrends = Array.from(compTrendMap.entries()).map(([period, data]) => ({
      name: period,
      income: data.income,
      expense: data.expense,
      savings: data.savings,
    }))

    setComparisonData(comparisonTrends)
  }

  function getCategoryLabel(categoryValue) {
    const category = categories.find((c) => c.value === categoryValue)
    return category ? category.label : categoryValue
  }

  // Helper function to get week number
  function getWeekNumber(date) {
    const d = new Date(date)
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() + 4 - (d.getDay() || 7))
    const yearStart = new Date(d.getFullYear(), 0, 1)
    return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  }

  function handleCategoryChange(value) {
    if (value === "all") {
      setSelectedCategories([])
    } else {
      setSelectedCategories((prev) => {
        if (prev.includes(value)) {
          return prev.filter((cat) => cat !== value)
        } else {
          return [...prev, value]
        }
      })
    }
  }

  function calculateChange(current, previous) {
    if (previous === 0) return current > 0 ? 100 : 0
    return ((current - previous) / previous) * 100
  }

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Spending Analysis</CardTitle>
          <CardDescription>Analyze your spending patterns and trends</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="date-range">Date Range</Label>
              <Select value={dateRange} onValueChange={setDateRange}>
                <SelectTrigger id="date-range">
                  <SelectValue placeholder="Select date range" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7days">Last 7 Days</SelectItem>
                  <SelectItem value="30days">Last 30 Days</SelectItem>
                  <SelectItem value="90days">Last 90 Days</SelectItem>
                  <SelectItem value="thisMonth">This Month</SelectItem>
                  <SelectItem value="lastMonth">Last Month</SelectItem>
                  <SelectItem value="thisYear">This Year</SelectItem>
                  <SelectItem value="lastYear">Last Year</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {dateRange === "custom" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="start-date">Start Date</Label>
                  <Input
                    id="start-date"
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="end-date">End Date</Label>
                  <Input
                    id="end-date"
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label htmlFor="group-by">Group By</Label>
              <Select value={groupBy} onValueChange={setGroupBy}>
                <SelectTrigger id="group-by">
                  <SelectValue placeholder="Group by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="day">Day</SelectItem>
                  <SelectItem value="week">Week</SelectItem>
                  <SelectItem value="month">Month</SelectItem>
                  <SelectItem value="year">Year</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="chart-type">Chart Type</Label>
              <Select value={chartType} onValueChange={setChartType}>
                <SelectTrigger id="chart-type">
                  <SelectValue placeholder="Chart type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="line">Line Chart</SelectItem>
                  <SelectItem value="bar">Bar Chart</SelectItem>
                  <SelectItem value="pie">Pie Chart</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="categories">Categories</Label>
              <Select
                value={selectedCategories.length > 0 ? selectedCategories[0] : "all"}
                onValueChange={handleCategoryChange}
              >
                <SelectTrigger id="categories">
                  <SelectValue placeholder="Select categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.value} value={cat.value}>
                      {cat.label} {selectedCategories.includes(cat.value) && "✓"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-end space-x-2">
              <Button variant="outline" className="flex-1" onClick={() => setComparisonMode(!comparisonMode)}>
                {comparisonMode ? "Hide Comparison" : "Compare Periods"}
              </Button>

              <Button variant="outline" onClick={() => setShowAnomalies(!showAnomalies)}>
                {showAnomalies ? "Hide Anomalies" : "Show Anomalies"}
              </Button>
            </div>

            {comparisonMode && (
              <div className="space-y-2">
                <Label htmlFor="comparison-period">Compare With</Label>
                <Select value={comparisonDateRange} onValueChange={setComparisonDateRange}>
                  <SelectTrigger id="comparison-period">
                    <SelectValue placeholder="Select comparison period" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="previousPeriod">Previous Period</SelectItem>
                    <SelectItem value="sameLastYear">Same Period Last Year</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="card-hover">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Income</CardTitle>
            <ArrowUpRight className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(summary.totalIncome)}</div>
            {comparisonMode && (
              <div className="mt-2 flex items-center text-xs">
                <span className="text-muted-foreground">vs {formatCurrency(comparisonSummary.totalIncome)}</span>
                <span
                  className={`ml-2 ${calculateChange(summary.totalIncome, comparisonSummary.totalIncome) >= 0 ? "text-green-500" : "text-red-500"}`}
                >
                  {calculateChange(summary.totalIncome, comparisonSummary.totalIncome).toFixed(1)}%
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="card-hover">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Expenses</CardTitle>
            <ArrowDownRight className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(summary.totalExpenses)}</div>
            {comparisonMode && (
              <div className="mt-2 flex items-center text-xs">
                <span className="text-muted-foreground">vs {formatCurrency(comparisonSummary.totalExpenses)}</span>
                <span
                  className={`ml-2 ${calculateChange(summary.totalExpenses, comparisonSummary.totalExpenses) < 0 ? "text-green-500" : "text-red-500"}`}
                >
                  {calculateChange(summary.totalExpenses, comparisonSummary.totalExpenses).toFixed(1)}%
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="card-hover">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Net Savings</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${summary.netSavings >= 0 ? "text-green-600" : "text-red-600"}`}>
              {formatCurrency(summary.netSavings)}
            </div>
            {comparisonMode && (
              <div className="mt-2 flex items-center text-xs">
                <span className="text-muted-foreground">vs {formatCurrency(comparisonSummary.netSavings)}</span>
                <span
                  className={`ml-2 ${calculateChange(summary.netSavings, comparisonSummary.netSavings) >= 0 ? "text-green-500" : "text-red-500"}`}
                >
                  {calculateChange(summary.netSavings, comparisonSummary.netSavings).toFixed(1)}%
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="trends">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="trends">Spending Trends</TabsTrigger>
          <TabsTrigger value="categories">Category Breakdown</TabsTrigger>
          <TabsTrigger value="insights">Insights & Anomalies</TabsTrigger>
        </TabsList>

        <TabsContent value="trends" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Spending Trends</CardTitle>
              <CardDescription>
                {`${summary.startDate ? formatDate(summary.startDate) : "N/A"} to ${summary.endDate ? formatDate(summary.endDate) : "N/A"}`}
                {comparisonMode &&
                  ` vs ${comparisonSummary.startDate ? formatDate(comparisonSummary.startDate) : "N/A"} to ${comparisonSummary.endDate ? formatDate(comparisonSummary.endDate) : "N/A"}`}
              </CardDescription>
            </CardHeader>
            <CardContent className="h-96">
              {trendData.length > 0 ? (
                chartType === "line" ? (
                  <ChartContainer className="h-full w-full">
                    <LineChart
                      data={trendData}
                      index="name"
                      categories={comparisonMode ? ["expense"] : ["income", "expense", "savings"]}
                      colors={comparisonMode ? ["#ef4444"] : ["#22c55e", "#ef4444", "#3b82f6"]}
                      valueFormatter={(value) => formatCurrency(value)}
                      showLegend
                      showXAxis
                      showYAxis
                      showGridLines
                    />
                    {comparisonMode && comparisonData.length > 0 && (
                      <LineChart
                        data={comparisonData}
                        index="name"
                        categories={["expense"]}
                        colors={["#9ca3af"]}
                        valueFormatter={(value) => formatCurrency(value)}
                        showLegend
                        showXAxis={false}
                        showYAxis={false}
                        showGridLines={false}
                      />
                    )}
                  </ChartContainer>
                ) : chartType === "bar" ? (
                  <ChartContainer className="h-full w-full">
                    <BarChart
                      data={trendData}
                      index="name"
                      categories={comparisonMode ? ["expense"] : ["income", "expense", "savings"]}
                      colors={comparisonMode ? ["#ef4444"] : ["#22c55e", "#ef4444", "#3b82f6"]}
                      valueFormatter={(value) => formatCurrency(value)}
                      showLegend
                      showXAxis
                      showYAxis
                      showGridLines
                    />
                  </ChartContainer>
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <p className="text-muted-foreground">
                      Pie chart is not suitable for trend data. Please select a different chart type.
                    </p>
                  </div>
                )
              ) : (
                <div className="flex h-full items-center justify-center">
                  <p className="text-muted-foreground">No data available for the selected period</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Category Breakdown</CardTitle>
              <CardDescription>{`${summary.startDate ? formatDate(summary.startDate) : "N/A"} to ${summary.endDate ? formatDate(summary.endDate) : "N/A"}`}</CardDescription>
            </CardHeader>
            <CardContent className="h-96">
              {categoryData.length > 0 ? (
                chartType === "pie" ? (
                  <ChartContainer className="h-full w-full">
                    <PieChart
                      data={categoryData}
                      index="name"
                      category="value"
                      valueFormatter={(value) => formatCurrency(value)}
                      showAnimation
                      showTooltip
                      showLegend
                    />
                  </ChartContainer>
                ) : chartType === "bar" ? (
                  <ChartContainer className="h-full w-full">
                    <BarChart
                      data={categoryData}
                      index="name"
                      categories={["value"]}
                      colors={["#3b82f6"]}
                      valueFormatter={(value) => formatCurrency(value)}
                      showLegend={false}
                      showXAxis
                      showYAxis
                      showGridLines
                    />
                  </ChartContainer>
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <p className="text-muted-foreground">
                      Line chart is not suitable for category data. Please select a different chart type.
                    </p>
                  </div>
                )
              ) : (
                <div className="flex h-full items-center justify-center">
                  <p className="text-muted-foreground">No data available for the selected period</p>
                </div>
              )}
            </CardContent>
          </Card>

          {categoryData.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Top Spending Categories</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {categoryData.slice(0, 5).map((category, index) => (
                    <div key={index} className="flex items-center justify-between">
                      <div className="flex items-center">
                        <div className={`mr-2 h-3 w-3 rounded-full bg-primary opacity-${90 - index * 15}`}></div>
                        <span>{category.name}</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="font-medium">{formatCurrency(category.value)}</span>
                        <span className="text-xs text-muted-foreground">({category.percentage.toFixed(1)}%)</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="insights" className="space-y-4">
          {showAnomalies && anomalies.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Spending Anomalies</CardTitle>
                <CardDescription>Unusual spending patterns detected</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {anomalies.slice(0, 5).map((anomaly, index) => (
                    <Alert key={index} variant="destructive" className="bg-red-50 dark:bg-red-900/20">
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>
                        {formatCurrency(anomaly.amount)} on {formatDate(anomaly.date)}
                      </AlertTitle>
                      <AlertDescription className="flex flex-col">
                        <span>
                          {anomaly.description} ({getCategoryLabel(anomaly.category)})
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {anomaly.percentAboveAverage.toFixed(0)}% above your average spending of{" "}
                          {formatCurrency(anomaly.average)} in this category
                        </span>
                      </AlertDescription>
                    </Alert>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Spending Insights</CardTitle>
              <CardDescription>Analysis of your spending patterns</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Top spending day */}
                {trendData.length > 0 && (
                  <div className="rounded-lg border p-4">
                    <h3 className="font-medium">Top Spending Period</h3>
                    {(() => {
                      const topSpending = [...trendData].sort((a, b) => b.expense - a.expense)[0]
                      return (
                        <p className="text-sm text-muted-foreground">
                          Your highest spending was {formatCurrency(topSpending.expense)} in {topSpending.name}
                        </p>
                      )
                    })()}
                  </div>
                )}

                {/* Savings rate */}
                {summary.totalIncome > 0 && (
                  <div className="rounded-lg border p-4">
                    <h3 className="font-medium">Savings Rate</h3>
                    <p className="text-sm text-muted-foreground">
                      Your savings rate is {((summary.netSavings / summary.totalIncome) * 100).toFixed(1)}%
                      {comparisonMode &&
                        ` compared to ${((comparisonSummary.netSavings / comparisonSummary.totalIncome) * 100).toFixed(1)}% in the previous period`}
                    </p>
                  </div>
                )}

                {/* Category insights */}
                {categoryData.length > 0 && (
                  <div className="rounded-lg border p-4">
                    <h3 className="font-medium">Category Insights</h3>
                    <p className="text-sm text-muted-foreground">
                      Your top spending category is {categoryData[0].name} at {formatCurrency(categoryData[0].value)} (
                      {categoryData[0].percentage.toFixed(1)}% of total)
                    </p>
                  </div>
                )}

                {/* Budget status */}
                {budgets.length > 0 && (
                  <div className="rounded-lg border p-4">
                    <h3 className="font-medium">Budget Status</h3>
                    {(() => {
                      const overBudgetCategories = budgets.filter((budget) => {
                        const spent =
                          categoryData.find((cat) => getCategoryLabel(budget.category) === cat.name)?.value || 0
                        return spent > budget.limit
                      })

                      if (overBudgetCategories.length > 0) {
                        return (
                          <p className="text-sm text-muted-foreground">
                            You are over budget in {overBudgetCategories.length}{" "}
                            {overBudgetCategories.length === 1 ? "category" : "categories"}
                          </p>
                        )
                      } else {
                        return <p className="text-sm text-muted-foreground">You are within budget for all categories</p>
                      }
                    })()}
                  </div>
                )}

                {/* Period comparison */}
                {comparisonMode && (
                  <div className="rounded-lg border p-4">
                    <h3 className="font-medium">Period Comparison</h3>
                    <p className="text-sm text-muted-foreground">
                      {summary.totalExpenses > comparisonSummary.totalExpenses
                        ? `You spent ${formatCurrency(summary.totalExpenses - comparisonSummary.totalExpenses)} more than the previous period`
                        : `You spent ${formatCurrency(comparisonSummary.totalExpenses - summary.totalExpenses)} less than the previous period`}
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
