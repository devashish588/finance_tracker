"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react"
import { initDB } from "@/lib/db"
import { formatCurrency } from "@/lib/utils"
import { SpendingChart } from "@/components/spending-chart"
import { CategoryChart } from "@/components/category-chart"
import { BudgetProgress } from "@/components/budget-progress"
import { IncomeExpenseChart } from "@/components/income-expense-chart"
import { GoalsProgressChart } from "@/components/goals-progress-chart"
import { LatestTransactions } from "@/components/latest-transactions"

type TTx = {
  id?: number
  type: "income" | "expense"
  amount: number
  category: string
  description: string
  date: string
}

type TBudget = {
  id?: number
  category: string
  limit: number
  period: "monthly" | "weekly" | "yearly"
}

type TGoal = {
  id?: number
  type: string
  target?: number
  progress?: number
}

export default function Dashboard() {
  const [transactions, setTransactions] = useState<TTx[]>([])
  const [budgets, setBudgets] = useState<TBudget[]>([])
  const [summary, setSummary] = useState({
    totalIncome: 0,
    totalExpenses: 0,
    balance: 0,
    recentTransactions: [] as TTx[],
  })
  const [isLoading, setIsLoading] = useState(true)
  const [goals, setGoals] = useState<TGoal[]>([])

  useEffect(() => {
    let isMounted = true

    async function loadDataWithRetry(retries = 1) {
      try {
        const db = await initDB()

        // Perform reads in parallel
        const [txs, bgs, goalsData] = await Promise.all([
          db.getAll("transactions"),
          db.getAll("budgets"),
          db.getAll("goals"),
        ])

        if (!isMounted) return

        const txList = (txs as TTx[]) || []
        const budgetList = (bgs as TBudget[]) || []
        const goalList = (goalsData as TGoal[]) || []

        setTransactions(txList)
        setBudgets(budgetList)
        setGoals(goalList)

        // Calculate summary
        const totalIncome = txList.filter((t) => t.type === "income").reduce((sum, t) => sum + Number(t.amount || 0), 0)

        const totalExpenses = txList
          .filter((t) => t.type === "expense")
          .reduce((sum, t) => sum + Number(t.amount || 0), 0)

        const balance = totalIncome - totalExpenses

        // Get recent transactions (last 5)
        const recentTransactions = [...txList]
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
          .slice(0, 5)

        setSummary({
          totalIncome,
          totalExpenses,
          balance,
          recentTransactions,
        })

        setIsLoading(false)
      } catch (error) {
        const msg = String(error)
        // Retry once on transient closing/version change errors
        if (retries > 0 && /InvalidStateError|closing|versionchange/i.test(msg)) {
          await new Promise((r) => setTimeout(r, 20))
          return loadDataWithRetry(retries - 1)
        }
        console.error("Error loading dashboard data:", error)
        if (isMounted) setIsLoading(false)
      }
    }

    loadDataWithRetry()

    return () => {
      isMounted = false
    }
  }, [])

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="card-hover overflow-hidden border-l-4 border-l-green-500 transition-all">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Income</CardTitle>
            <ArrowUpIcon className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(summary.totalIncome)}</div>
          </CardContent>
        </Card>

        <Card className="card-hover overflow-hidden border-l-4 border-l-red-500 transition-all">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Expenses</CardTitle>
            <ArrowDownIcon className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(summary.totalExpenses)}</div>
          </CardContent>
        </Card>

        <Card className="card-hover overflow-hidden border-l-4 border-l-primary transition-all">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Current Balance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${summary.balance >= 0 ? "text-green-600" : "text-red-600"}`}>
              {formatCurrency(summary.balance)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Income vs Expense Chart */}
      <Card className="card-hover">
        <CardHeader>
          <CardTitle>Income vs Expenses</CardTitle>
          <CardDescription>Compare your income and expenses over time</CardDescription>
        </CardHeader>
        <CardContent>
          <IncomeExpenseChart transactions={transactions} />
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Latest Transactions */}
        <Card className="card-hover">
          <CardHeader>
            <CardTitle>Latest Transactions</CardTitle>
            <CardDescription>Your most recent financial activities</CardDescription>
          </CardHeader>
          <CardContent>
            <LatestTransactions transactions={transactions} limit={5} />
          </CardContent>
        </Card>

        {/* Financial Goals */}
        <Card className="card-hover">
          <CardHeader>
            <CardTitle>Financial Goals Progress</CardTitle>
            <CardDescription>Track your progress towards your financial goals</CardDescription>
          </CardHeader>
          <CardContent>
            <GoalsProgressChart goals={goals} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Spending Overview */}
        <Card className="card-hover col-span-1 md:col-span-2">
          <CardHeader>
            <CardTitle>Spending Overview</CardTitle>
            <CardDescription>Your financial activity over time</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="spending">
              <TabsList className="mb-4">
                <TabsTrigger value="spending">Spending Trends</TabsTrigger>
                <TabsTrigger value="categories">Categories</TabsTrigger>
              </TabsList>
              <TabsContent value="spending" className="h-80">
                <SpendingChart transactions={transactions} />
              </TabsContent>
              <TabsContent value="categories" className="h-80">
                <CategoryChart transactions={transactions} />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      {/* Budget Status */}
      <Card className="card-hover">
        <CardHeader>
          <CardTitle>Budget Status</CardTitle>
          <CardDescription>Your spending against budget limits</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {budgets.length > 0 ? (
              <BudgetProgress budgets={budgets} transactions={transactions} />
            ) : (
              <p className="text-sm text-muted-foreground">
                No budgets set. Go to the Budget tab to set up your first budget.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
