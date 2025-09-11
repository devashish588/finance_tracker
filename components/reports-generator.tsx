"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Progress } from "@/components/ui/progress"
import { initDB } from "@/lib/db"
import { useToast } from "@/hooks/use-toast"
import {
  type ReportType,
  type ReportFormat,
  type DateRange,
  type ReportParams,
  type ReportData,
  prepareReportData,
  generatePDFReport,
  generateExcelReport,
  generateCSVReport,
} from "@/lib/reports-utils"
import { Download, CheckCircle2, AlertCircle, Loader2 } from "lucide-react"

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

export default function ReportsGenerator() {
  const [transactions, setTransactions] = useState([])
  const [budgets, setBudgets] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isGenerating, setIsGenerating] = useState(false)
  const [progress, setProgress] = useState(0)
  const [reportParams, setReportParams] = useState<ReportParams>({
    type: "summary",
    format: "pdf",
    dateRange: "30days",
    includeIncome: true,
    includeExpense: true,
    groupBy: "month",
  })
  const [customStartDate, setCustomStartDate] = useState("")
  const [customEndDate, setCustomEndDate] = useState("")
  const [selectedCategories, setSelectedCategories] = useState([])
  const [reportPreview, setReportPreview] = useState<ReportData | null>(null)
  const [generatedFilename, setGeneratedFilename] = useState("")
  const [reportStatus, setReportStatus] = useState<"idle" | "success" | "error">("idle")
  const { toast } = useToast()

  useEffect(() => {
    loadData()
  }, [])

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
        description: "Failed to load data for reports",
        variant: "destructive",
      })
      setIsLoading(false)
    }
  }

  const handleReportTypeChange = (value: ReportType) => {
    setReportParams((prev) => ({ ...prev, type: value }))
  }

  const handleFormatChange = (value: ReportFormat) => {
    setReportParams((prev) => ({ ...prev, format: value }))
  }

  const handleDateRangeChange = (value: DateRange) => {
    setReportParams((prev) => ({ ...prev, dateRange: value }))
  }

  const handleGroupByChange = (value: string) => {
    setReportParams((prev) => ({ ...prev, groupBy: value as "day" | "week" | "month" }))
  }

  const handleCategoryChange = (category: string, checked: boolean) => {
    if (category === "all") {
      setSelectedCategories(checked ? categories.map((c) => c.value) : [])
    } else {
      setSelectedCategories((prev) => {
        if (checked) {
          return [...prev, category]
        } else {
          return prev.filter((c) => c !== category)
        }
      })
    }
  }

  const handleIncludeChange = (type: "income" | "expense", checked: boolean) => {
    if (type === "income") {
      setReportParams((prev) => ({ ...prev, includeIncome: checked }))
    } else {
      setReportParams((prev) => ({ ...prev, includeExpense: checked }))
    }
  }

  const generateReportPreview = async () => {
    try {
      setIsGenerating(true)
      setProgress(10)

      // Prepare report parameters
      const params: ReportParams = {
        ...reportParams,
        startDate: reportParams.dateRange === "custom" ? customStartDate : undefined,
        endDate: reportParams.dateRange === "custom" ? customEndDate : undefined,
        categories: selectedCategories.length > 0 ? selectedCategories : undefined,
      }

      setProgress(30)

      // Prepare report data
      const reportData = await prepareReportData(transactions, budgets, params)

      setProgress(70)
      setReportPreview(reportData)

      setProgress(100)
      setReportStatus("success")
    } catch (error) {
      console.error("Error generating report preview:", error)
      toast({
        title: "Error",
        description: "Failed to generate report preview",
        variant: "destructive",
      })
      setReportStatus("error")
    } finally {
      setTimeout(() => {
        setIsGenerating(false)
        setProgress(0)
      }, 500)
    }
  }

  const generateReport = async () => {
    try {
      setIsGenerating(true)
      setProgress(10)

      // Prepare report parameters
      const params: ReportParams = {
        ...reportParams,
        startDate: reportParams.dateRange === "custom" ? customStartDate : undefined,
        endDate: reportParams.dateRange === "custom" ? customEndDate : undefined,
        categories: selectedCategories.length > 0 ? selectedCategories : undefined,
      }

      setProgress(30)

      // Prepare report data
      const reportData = await prepareReportData(transactions, budgets, params)

      setProgress(50)

      // Generate report based on format
      let filename = ""

      if (params.format === "pdf") {
        filename = generatePDFReport(reportData, params)
      } else if (params.format === "excel") {
        filename = generateExcelReport(reportData, params)
      } else {
        filename = generateCSVReport(reportData, params)
      }

      setProgress(90)
      setGeneratedFilename(filename)

      toast({
        title: "Report Generated",
        description: `Your report has been generated as ${filename}`,
      })

      setProgress(100)
      setReportStatus("success")
    } catch (error) {
      console.error("Error generating report:", error)
      toast({
        title: "Error",
        description: "Failed to generate report",
        variant: "destructive",
      })
      setReportStatus("error")
    } finally {
      setTimeout(() => {
        setIsGenerating(false)
        setProgress(0)
      }, 500)
    }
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
          <CardTitle>Generate Financial Reports</CardTitle>
          <CardDescription>Create customized reports of your financial data</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="parameters">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="parameters">Report Parameters</TabsTrigger>
              <TabsTrigger value="preview" disabled={!reportPreview}>
                Report Preview
              </TabsTrigger>
            </TabsList>

            <TabsContent value="parameters" className="space-y-4 pt-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="report-type">Report Type</Label>
                  <Select value={reportParams.type} onValueChange={handleReportTypeChange}>
                    <SelectTrigger id="report-type">
                      <SelectValue placeholder="Select report type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="summary">Summary Report</SelectItem>
                      <SelectItem value="category">Category Breakdown</SelectItem>
                      <SelectItem value="trend">Trend Analysis</SelectItem>
                      <SelectItem value="budget">Budget Status</SelectItem>
                      <SelectItem value="custom">Custom Report</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="report-format">Report Format</Label>
                  <Select value={reportParams.format} onValueChange={handleFormatChange}>
                    <SelectTrigger id="report-format">
                      <SelectValue placeholder="Select format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pdf">PDF Document</SelectItem>
                      <SelectItem value="excel">Excel Spreadsheet</SelectItem>
                      <SelectItem value="csv">CSV File</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="date-range">Date Range</Label>
                  <Select value={reportParams.dateRange} onValueChange={handleDateRangeChange}>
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

                {reportParams.dateRange === "custom" && (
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
                  <Select value={reportParams.groupBy} onValueChange={handleGroupByChange}>
                    <SelectTrigger id="group-by">
                      <SelectValue placeholder="Group by" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="day">Day</SelectItem>
                      <SelectItem value="week">Week</SelectItem>
                      <SelectItem value="month">Month</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Include Transaction Types</Label>
                <div className="flex space-x-4">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="include-income"
                      checked={reportParams.includeIncome}
                      onCheckedChange={(checked) => handleIncludeChange("income", checked as boolean)}
                    />
                    <label
                      htmlFor="include-income"
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                    >
                      Income
                    </label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="include-expense"
                      checked={reportParams.includeExpense}
                      onCheckedChange={(checked) => handleIncludeChange("expense", checked as boolean)}
                    />
                    <label
                      htmlFor="include-expense"
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                    >
                      Expenses
                    </label>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Filter Categories</Label>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="category-all"
                      checked={selectedCategories.length === categories.length}
                      onCheckedChange={(checked) => handleCategoryChange("all", checked as boolean)}
                    />
                    <label
                      htmlFor="category-all"
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                    >
                      All Categories
                    </label>
                  </div>

                  {categories.map((category) => (
                    <div key={category.value} className="flex items-center space-x-2">
                      <Checkbox
                        id={`category-${category.value}`}
                        checked={selectedCategories.includes(category.value)}
                        onCheckedChange={(checked) => handleCategoryChange(category.value, checked as boolean)}
                      />
                      <label
                        htmlFor={`category-${category.value}`}
                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                      >
                        {category.label}
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex space-x-4 pt-4">
                <Button onClick={generateReportPreview} disabled={isGenerating} className="flex-1">
                  {isGenerating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Generating Preview...
                    </>
                  ) : (
                    "Generate Preview"
                  )}
                </Button>

                <Button onClick={generateReport} disabled={isGenerating} className="flex-1">
                  {isGenerating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Generating Report...
                    </>
                  ) : (
                    <>
                      <Download className="mr-2 h-4 w-4" />
                      Generate Report
                    </>
                  )}
                </Button>
              </div>

              {isGenerating && (
                <div className="space-y-2">
                  <Progress value={progress} className="h-2" />
                  <p className="text-center text-sm text-muted-foreground">
                    {progress < 100 ? "Generating report..." : "Report complete!"}
                  </p>
                </div>
              )}

              {reportStatus === "success" && !isGenerating && (
                <Alert className="bg-green-50 text-green-800 dark:bg-green-900/20 dark:text-green-50">
                  <CheckCircle2 className="h-4 w-4" />
                  <AlertTitle>Report Generated</AlertTitle>
                  <AlertDescription>
                    {generatedFilename
                      ? `Your report has been generated as ${generatedFilename}`
                      : "Report preview is ready"}
                  </AlertDescription>
                </Alert>
              )}

              {reportStatus === "error" && !isGenerating && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Error</AlertTitle>
                  <AlertDescription>There was an error generating your report. Please try again.</AlertDescription>
                </Alert>
              )}
            </TabsContent>

            <TabsContent value="preview" className="space-y-4 pt-4">
              {reportPreview && (
                <div className="space-y-6">
                  <Card>
                    <CardHeader>
                      <CardTitle>Report Summary</CardTitle>
                      <CardDescription>
                        {`Period: ${new Date(reportPreview.summary.startDate).toLocaleDateString()} to ${new Date(reportPreview.summary.endDate).toLocaleDateString()}`}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-lg border p-3">
                          <div className="text-sm font-medium text-muted-foreground">Total Income</div>
                          <div className="text-2xl font-bold text-green-600">
                            {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
                              reportPreview.summary.totalIncome,
                            )}
                          </div>
                        </div>

                        <div className="rounded-lg border p-3">
                          <div className="text-sm font-medium text-muted-foreground">Total Expenses</div>
                          <div className="text-2xl font-bold text-red-600">
                            {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
                              reportPreview.summary.totalExpenses,
                            )}
                          </div>
                        </div>

                        <div className="rounded-lg border p-3">
                          <div className="text-sm font-medium text-muted-foreground">Net Savings</div>
                          <div
                            className={`text-2xl font-bold ${reportPreview.summary.netSavings >= 0 ? "text-green-600" : "text-red-600"}`}
                          >
                            {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
                              reportPreview.summary.netSavings,
                            )}
                          </div>
                        </div>

                        <div className="rounded-lg border p-3">
                          <div className="text-sm font-medium text-muted-foreground">Transaction Count</div>
                          <div className="text-2xl font-bold">{reportPreview.summary.transactionCount}</div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {reportPreview.categoryBreakdown.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle>Category Breakdown</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          {reportPreview.categoryBreakdown.slice(0, 5).map((category, index) => (
                            <div key={index} className="flex items-center justify-between">
                              <div className="flex items-center">
                                <div
                                  className={`mr-2 h-3 w-3 rounded-full bg-primary opacity-${90 - index * 15}`}
                                ></div>
                                <span>{category.category}</span>
                              </div>
                              <div className="flex items-center space-x-2">
                                <span className="font-medium">
                                  {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
                                    category.amount,
                                  )}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  ({category.percentage.toFixed(1)}%)
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {reportPreview.budgetStatus && reportPreview.budgetStatus.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle>Budget Status</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          {reportPreview.budgetStatus.map((budget, index) => (
                            <div key={index} className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span>{budget.category}</span>
                                <span className={budget.remaining >= 0 ? "text-green-600" : "text-red-600"}>
                                  {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
                                    budget.spent,
                                  )}{" "}
                                  /
                                  {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
                                    budget.limit,
                                  )}
                                </span>
                              </div>
                              <Progress
                                value={budget.percentage > 100 ? 100 : budget.percentage}
                                className={`h-2 ${budget.percentage > 100 ? "bg-red-200" : "bg-green-200"}`}
                                indicatorClassName={budget.percentage > 100 ? "bg-red-600" : "bg-green-600"}
                              />
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {reportPreview.trends && reportPreview.trends.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle>Spending Trends</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          <div className="overflow-x-auto">
                            <table className="w-full">
                              <thead>
                                <tr className="border-b">
                                  <th className="pb-2 text-left">Period</th>
                                  <th className="pb-2 text-right">Income</th>
                                  <th className="pb-2 text-right">Expenses</th>
                                  <th className="pb-2 text-right">Savings</th>
                                </tr>
                              </thead>
                              <tbody>
                                {reportPreview.trends.map((trend, index) => (
                                  <tr key={index} className="border-b">
                                    <td className="py-2">{trend.period}</td>
                                    <td className="py-2 text-right text-green-600">
                                      {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
                                        trend.income,
                                      )}
                                    </td>
                                    <td className="py-2 text-right text-red-600">
                                      {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
                                        trend.expense,
                                      )}
                                    </td>
                                    <td
                                      className={`py-2 text-right ${trend.savings >= 0 ? "text-green-600" : "text-red-600"}`}
                                    >
                                      {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
                                        trend.savings,
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  <div className="flex justify-end">
                    <Button onClick={generateReport} disabled={isGenerating}>
                      {isGenerating ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Generating...
                        </>
                      ) : (
                        <>
                          <Download className="mr-2 h-4 w-4" />
                          Download Full Report
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
