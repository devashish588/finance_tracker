"use client"

import { ChartContainer, LineChart } from "@/components/ui/chart"
import { formatINR } from "@/lib/utils"

const data = [
  {
    month: "Jan",
    revenue: 450000,
  },
  {
    month: "Feb",
    revenue: 620000,
  },
  {
    month: "Mar",
    revenue: 580000,
  },
  {
    month: "Apr",
    revenue: 780000,
  },
  {
    month: "May",
    revenue: 890000,
  },
  {
    month: "Jun",
    revenue: 1050000,
  },
  {
    month: "Jul",
    revenue: 950000,
  },
  {
    month: "Aug",
    revenue: 1250000,
  },
  {
    month: "Sep",
    revenue: 1458000,
  },
  {
    month: "Oct",
    revenue: 1350000,
  },
  {
    month: "Nov",
    revenue: 1600000,
  },
  {
    month: "Dec",
    revenue: 1750000,
  },
]

export function RevenueChart() {
  return (
    <ChartContainer className="aspect-[4/3] h-[350px] w-full">
      <LineChart
        data={data}
        index="month"
        categories={["revenue"]}
        colors={["hsl(var(--primary))"]}
        valueFormatter={(value) => formatINR(value)}
        showLegend={false}
        showXAxis
        showYAxis
        showGridLines
      />
    </ChartContainer>
  )
}
