"use client"

import { useEffect, useState } from "react"
import { Progress } from "@/components/ui/progress"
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

export function BudgetProgress({ budgets, transactions }) {
  const [budgetProgress, setBudgetProgress] = useState([])

  useEffect(() => {
    if (budgets.length > 0 && transactions.length > 0) {
      calculateBudgetProgress()
    }
  }, [budgets, transactions])

  const calculateBudgetProgress = () => {
    const today = new Date()
    const progress = budgets.map((budget) => {
      // Filter transactions by category and period
      let startDate

      if (budget.period === "weekly") {
        // Start of current week (Sunday)
        const day = today.getDay()
        startDate = new Date(today)
        startDate.setDate(today.getDate() - day)
        startDate.setHours(0, 0, 0, 0)
      } else if (budget.period === "monthly") {
        // Start of current month
        startDate = new Date(today.getFullYear(), today.getMonth(), 1)
      } else if (budget.period === "yearly") {
        // Start of current year
        startDate = new Date(today.getFullYear(), 0, 1)
      }

      // Filter expenses for this category in the current period
      const expenses = transactions.filter(
        (t) => t.type === "expense" && t.category === budget.category && new Date(t.date) >= startDate,
      )

      // Calculate total spent
      const spent = expenses.reduce((sum, t) => sum + Number(t.amount), 0)

      // Calculate percentage
      const percentage = Math.min(Math.round((spent / budget.limit) * 100), 100)

      return {
        ...budget,
        spent,
        percentage,
        remaining: budget.limit - spent,
        status: percentage >= 100 ? "exceeded" : percentage >= 80 ? "warning" : "good",
      }
    })

    // Sort by percentage (highest first)
    progress.sort((a, b) => b.percentage - a.percentage)

    setBudgetProgress(progress)
  }

  if (budgets.length === 0) {
    return <p className="text-sm text-muted-foreground">No budgets set</p>
  }

  return (
    <div className="space-y-4">
      {budgetProgress.map((budget) => (
        <div key={budget.id} className="space-y-2 rounded-lg bg-muted/50 p-3 transition-all hover:bg-muted">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">
                {categories.find((c) => c.value === budget.category)?.label || budget.category}
              </p>
              <p className="text-xs text-muted-foreground capitalize">{budget.period}</p>
            </div>
            <div className="text-right">
              <p
                className={`flex items-center justify-end text-sm font-medium ${budget.status === "exceeded" ? "text-red-600" : budget.status === "warning" ? "text-amber-600" : "text-green-600"}`}
              >
                {formatCurrency(budget.spent)} / {formatCurrency(budget.limit)}
              </p>
              <p className="flex items-center justify-end text-xs text-muted-foreground">
                {budget.remaining >= 0 ? (
                  <>{formatCurrency(budget.remaining)} remaining</>
                ) : (
                  <>{formatCurrency(Math.abs(budget.remaining))} over budget</>
                )}
              </p>
            </div>
          </div>
          <Progress
            value={budget.percentage}
            className={`h-2 ${budget.status === "exceeded" ? "bg-red-200" : budget.status === "warning" ? "bg-amber-200" : "bg-green-200"}`}
            indicatorClassName={`${budget.status === "exceeded" ? "bg-red-600" : budget.status === "warning" ? "bg-amber-600" : "bg-green-600"}`}
          />
        </div>
      ))}
    </div>
  )
}
