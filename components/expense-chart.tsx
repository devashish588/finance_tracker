"use client"

import { ChartContainer, PieChart } from "@/components/ui/chart"
import { formatINR } from "@/lib/utils"

const data = [
  {
    name: "Marketing",
    value: 180000,
  },
  {
    name: "Operations",
    value: 250000,
  },
  {
    name: "Salaries",
    value: 320000,
  },
  {
    name: "Rent",
    value: 85000,
  },
  {
    name: "Utilities",
    value: 45000,
  },
  {
    name: "Other",
    value: 78000,
  },
]

export function ExpenseChart() {
  return (
    <ChartContainer className="aspect-[4/3] h-[350px] w-full">
      <PieChart
        data={data}
        index="name"
        valueFormatter={(value) => formatINR(value)}
        category="value"
        showAnimation
        showTooltip
        showLegend
      />
    </ChartContainer>
  )
}
