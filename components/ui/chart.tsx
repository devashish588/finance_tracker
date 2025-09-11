"use client"

import { Card, CardContent } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import {
  Legend,
  Line,
  LineChart as RechartsLineChart,
  Pie,
  PieChart as RechartsPieChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from "recharts"

export function ChartContainer({ className, children }) {
  return (
    <Card className={className}>
      <CardContent className="p-4">{children}</CardContent>
    </Card>
  )
}

export function ChartTooltip({ content }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div></div>
        </TooltipTrigger>
        <TooltipContent sideOffset={8}>{content}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

// Update the chart colors to be more vibrant and theme-aware
export function LineChart({
  data,
  index,
  categories,
  colors,
  valueFormatter,
  showLegend,
  showXAxis,
  showYAxis,
  showGridLines,
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <RechartsLineChart data={data} margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
        {showGridLines && (
          <defs>
            <linearGradient id="colorUv" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.8} />
              <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
            </linearGradient>
          </defs>
        )}
        {showXAxis && <XAxis dataKey={index} />}
        {showYAxis && <YAxis tickFormatter={valueFormatter} />}
        {showGridLines && <CartesianGrid strokeDasharray="3 3" />}
        {categories.map((category, i) => (
          <Line
            key={category}
            type="monotone"
            dataKey={category}
            stroke={colors[i % colors.length] || "hsl(var(--primary))"}
            strokeWidth={3}
            dot={{ fill: colors[i % colors.length] || "hsl(var(--primary))" }}
            activeDot={{ r: 8, fill: colors[i % colors.length] || "hsl(var(--primary))" }}
          />
        ))}
        {showLegend && <Legend />}
        <RechartsTooltip formatter={valueFormatter} />
      </RechartsLineChart>
    </ResponsiveContainer>
  )
}

export function BarChart({
  data,
  index,
  categories,
  colors,
  valueFormatter,
  showLegend,
  showXAxis,
  showYAxis,
  showGridLines,
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <RechartsBarChart data={data} margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
        {showXAxis && <XAxis dataKey={index} />}
        {showYAxis && <YAxis tickFormatter={valueFormatter} />}
        {showGridLines && <CartesianGrid strokeDasharray="3 3" />}
        {categories.map((category, i) => (
          <Bar
            key={category}
            dataKey={category}
            fill={colors[i % colors.length] || "hsl(var(--primary))"}
            radius={[4, 4, 0, 0]}
          />
        ))}
        {showLegend && <Legend />}
        <RechartsTooltip formatter={valueFormatter} />
      </RechartsBarChart>
    </ResponsiveContainer>
  )
}

export function PieChart({ data, index, category, valueFormatter, showAnimation, showTooltip, showLegend }) {
  // Use theme-aware colors
  const COLORS = [
    "hsl(var(--primary))",
    "hsl(142 76% 36%)",
    "hsl(267 75% 54%)",
    "hsl(358 75% 59%)",
    "hsl(32 94% 62%)",
    "hsl(190 95% 39%)",
  ]

  return (
    <ResponsiveContainer width="100%" height="100%">
      <RechartsPieChart width={400} height={400}>
        <Pie
          dataKey={category}
          isAnimationActive={showAnimation}
          data={data}
          cx="50%"
          cy="50%"
          outerRadius={80}
          fill="hsl(var(--primary))"
          label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
        >
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>
        {showTooltip && <RechartsTooltip formatter={(value) => valueFormatter(value)} />}
        {showLegend && <Legend />}
      </RechartsPieChart>
    </ResponsiveContainer>
  )
}

import { Cell } from "recharts"
