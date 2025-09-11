"use client"

import { useState, useEffect } from "react"
import { Progress } from "@/components/ui/progress"
import { ChartContainer, PieChart } from "@/components/ui/chart"
import { formatCurrency } from "@/lib/utils"
import { Target, CheckCircle2, Clock } from "lucide-react"

export function GoalsProgressChart({ goals }) {
  const [chartData, setChartData] = useState([])

  useEffect(() => {
    if (goals && goals.length > 0) {
      prepareChartData()
    }
  }, [goals])

  const prepareChartData = () => {
    // Calculate progress for each goal
    const data = goals.map((goal) => {
      const progress = Math.min(Math.round((goal.currentAmount / goal.targetAmount) * 100), 100)

      // Safely handle the deadline date
      let deadlineDate
      try {
        deadlineDate = goal.deadline ? new Date(goal.deadline) : null
        // Check if date is valid
        if (deadlineDate && isNaN(deadlineDate.getTime())) {
          deadlineDate = null
        }
      } catch (error) {
        console.error("Invalid deadline date:", error)
        deadlineDate = null
      }

      return {
        name: goal.name,
        value: goal.currentAmount,
        target: goal.targetAmount,
        progress,
        remaining: goal.targetAmount - goal.currentAmount,
        deadline: deadlineDate,
      }
    })

    // Sort by progress (highest first)
    data.sort((a, b) => b.progress - a.progress)

    setChartData(data)
  }

  // For pie chart visualization
  const getPieData = () => {
    if (!chartData.length) return []

    // Get top 5 goals for visualization
    return chartData.slice(0, 5).map((goal) => ({
      name: goal.name,
      value: goal.progress,
    }))
  }

  if (!goals || goals.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center">
        <Target className="mb-2 h-10 w-10 text-muted-foreground" />
        <h3 className="text-lg font-medium">No financial goals set</h3>
        <p className="text-sm text-muted-foreground">Set your financial goals to track your progress</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-4">
          {chartData.slice(0, 3).map((goal, index) => (
            <div key={index} className="rounded-lg border p-4 transition-all hover:bg-muted/50">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  {goal.progress >= 100 ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <Target className="h-5 w-5 text-primary" />
                  )}
                  <h4 className="font-medium">{goal.name}</h4>
                </div>
                <span className={`text-sm font-medium ${goal.progress >= 100 ? "text-green-500" : "text-primary"}`}>
                  {goal.progress}%
                </span>
              </div>

              <Progress
                value={goal.progress}
                className="h-2"
                indicatorClassName={goal.progress >= 100 ? "bg-green-500" : ""}
              />

              <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                <div className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  <span>
                    {goal.deadline
                      ? goal.deadline > new Date()
                        ? `Due ${goal.deadline.toLocaleDateString()}`
                        : "Overdue"
                      : "No deadline"}
                  </span>
                </div>
                <span>
                  {formatCurrency(goal.value)} / {formatCurrency(goal.target)}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="h-[250px]">
          {getPieData().length > 0 && (
            <ChartContainer className="h-full w-full">
              <PieChart
                data={getPieData()}
                index="name"
                category="value"
                valueFormatter={(value) => `${value}%`}
                showAnimation
                showTooltip
                showLegend
              />
            </ChartContainer>
          )}
        </div>
      </div>
    </div>
  )
}
