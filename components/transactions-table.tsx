"use client"

import { useState } from "react"
import { ArrowUpDown, MoreHorizontal, ArrowUpRight, ArrowDownRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatINR } from "@/lib/utils"

const transactions = [
  {
    id: "TR-1234",
    date: "2023-10-15",
    description: "Client Payment - ABC Corp",
    category: "Income",
    amount: 250000,
    status: "completed",
    type: "credit",
  },
  {
    id: "TR-1235",
    date: "2023-10-14",
    description: "Office Rent",
    category: "Expense",
    amount: 85000,
    status: "completed",
    type: "debit",
  },
  {
    id: "TR-1236",
    date: "2023-10-12",
    description: "Marketing Campaign",
    category: "Expense",
    amount: 45000,
    status: "completed",
    type: "debit",
  },
  {
    id: "TR-1237",
    date: "2023-10-10",
    description: "Client Payment - XYZ Ltd",
    category: "Income",
    amount: 180000,
    status: "completed",
    type: "credit",
  },
  {
    id: "TR-1238",
    date: "2023-10-08",
    description: "Utility Bills",
    category: "Expense",
    amount: 12500,
    status: "completed",
    type: "debit",
  },
]

export function TransactionsTable() {
  const [sorting, setSorting] = useState({ column: "date", direction: "desc" })

  const sortedTransactions = [...transactions].sort((a, b) => {
    const direction = sorting.direction === "asc" ? 1 : -1

    if (sorting.column === "amount") {
      return (a.amount - b.amount) * direction
    }

    if (sorting.column === "date") {
      return (new Date(a.date).getTime() - new Date(b.date).getTime()) * direction
    }

    return a[sorting.column].localeCompare(b[sorting.column]) * direction
  })

  const handleSort = (column) => {
    setSorting((prev) => ({
      column,
      direction: prev.column === column && prev.direction === "asc" ? "desc" : "asc",
    }))
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[100px]">
              <Button
                variant="ghost"
                onClick={() => handleSort("id")}
                className="flex items-center gap-1 p-0 font-medium"
              >
                ID
                {sorting.column === "id" && <ArrowUpDown className="h-4 w-4" />}
              </Button>
            </TableHead>
            <TableHead>
              <Button
                variant="ghost"
                onClick={() => handleSort("date")}
                className="flex items-center gap-1 p-0 font-medium"
              >
                Date
                {sorting.column === "date" && <ArrowUpDown className="h-4 w-4" />}
              </Button>
            </TableHead>
            <TableHead>Description</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>
              <Button
                variant="ghost"
                onClick={() => handleSort("amount")}
                className="flex items-center gap-1 p-0 font-medium"
              >
                Amount
                {sorting.column === "amount" && <ArrowUpDown className="h-4 w-4" />}
              </Button>
            </TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedTransactions.map((transaction) => (
            <TableRow key={transaction.id}>
              <TableCell className="font-medium">{transaction.id}</TableCell>
              <TableCell>{new Date(transaction.date).toLocaleDateString("en-IN")}</TableCell>
              <TableCell>{transaction.description}</TableCell>
              <TableCell>{transaction.category}</TableCell>
              <TableCell className="flex items-center">
                {transaction.type === "credit" ? (
                  <ArrowUpRight className="mr-1 h-4 w-4 text-green-500" />
                ) : (
                  <ArrowDownRight className="mr-1 h-4 w-4 text-red-500" />
                )}
                <span className={transaction.type === "credit" ? "text-green-500" : "text-red-500"}>
                  {formatINR(transaction.amount)}
                </span>
              </TableCell>
              <TableCell>
                <div className="flex items-center">
                  <div className="mr-2 h-2 w-2 rounded-full bg-green-500"></div>
                  <span className="capitalize">{transaction.status}</span>
                </div>
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="h-8 w-8 p-0">
                      <span className="sr-only">Open menu</span>
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                    <DropdownMenuItem>View details</DropdownMenuItem>
                    <DropdownMenuItem>Download receipt</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem>Edit transaction</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
