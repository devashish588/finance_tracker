"use client"

import { ArrowUpRight, ArrowDownRight } from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"

export function LatestTransactions({ transactions, limit = 5 }) {
  // Sort transactions by date (newest first)
  const sortedTransactions = [...transactions]
    .sort((a, b) => {
      // Safely handle date comparison
      const dateA = a.date ? new Date(a.date).getTime() : 0
      const dateB = b.date ? new Date(b.date).getTime() : 0
      return dateB - dateA
    })
    .slice(0, limit)

  if (!sortedTransactions.length) {
    return (
      <div className="text-center py-4">
        <p className="text-muted-foreground">No transactions found</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {sortedTransactions.map((transaction) => (
        <div
          key={transaction.id}
          className="flex items-center justify-between rounded-lg bg-muted/50 p-3 transition-all hover:bg-muted"
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-full ${
                transaction.type === "income" ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
              }`}
            >
              {transaction.type === "income" ? (
                <ArrowUpRight className="h-5 w-5" />
              ) : (
                <ArrowDownRight className="h-5 w-5" />
              )}
            </div>

            <div>
              <p className="font-medium">{transaction.description}</p>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>{transaction.category}</span>
                <span>•</span>
                <span>{formatDate(transaction.date)}</span>
              </div>
            </div>
          </div>

          <div
            className={`flex items-center font-medium ${
              transaction.type === "income" ? "text-green-600" : "text-red-600"
            }`}
          >
            {transaction.type === "income" ? "+" : "-"}
            {formatCurrency(transaction.amount)}
          </div>
        </div>
      ))}
    </div>
  )
}
