"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/hooks/use-toast"
import { initDB } from "@/lib/db"
import { Search, Filter, Download, Trash2, ArrowUpDown } from "lucide-react"
import { cn } from "@/lib/utils"

interface Transaction {
  id: number
  type: "income" | "expense"
  amount: number
  category: string
  description: string
  date: string
  paymentMethod?: string
  transactionId?: string
  merchantName?: string
  status?: string
  createdAt?: string
}

interface TransactionHistoryProps {
  refreshKey?: number
}

export default function TransactionHistory({ refreshKey = 0 }: TransactionHistoryProps) {
  const { toast } = useToast()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [filteredTransactions, setFilteredTransactions] = useState<Transaction[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // Filters
  const [searchTerm, setSearchTerm] = useState("")
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [dateFromFilter, setDateFromFilter] = useState("")
  const [dateToFilter, setDateToFilter] = useState("")
  const [sortBy, setSortBy] = useState<"date" | "amount" | "description">("date")
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc")

  const categories = [
    "food",
    "transportation",
    "housing",
    "entertainment",
    "shopping",
    "healthcare",
    "education",
    "personal",
    "travel",
    "salary",
    "investment",
    "gift",
    "other",
  ]

  useEffect(() => {
    loadTransactions()
  }, [refreshKey])

  useEffect(() => {
    applyFilters()
  }, [transactions, searchTerm, typeFilter, categoryFilter, dateFromFilter, dateToFilter, sortBy, sortOrder])

  const loadTransactions = async () => {
    try {
      setIsLoading(true)
      const db = await initDB()
      const allTransactions = await db.getAll("transactions")
      setTransactions(allTransactions)
    } catch (error) {
      toast({
        title: "Error loading transactions",
        description: "Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const applyFilters = () => {
    let filtered = [...transactions]

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(
        (t) =>
          t.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
          t.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
          t.merchantName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          t.transactionId?.toLowerCase().includes(searchTerm.toLowerCase()),
      )
    }

    // Type filter
    if (typeFilter !== "all") {
      filtered = filtered.filter((t) => t.type === typeFilter)
    }

    // Category filter
    if (categoryFilter !== "all") {
      filtered = filtered.filter((t) => t.category === categoryFilter)
    }

    // Date filters
    if (dateFromFilter) {
      filtered = filtered.filter((t) => t.date >= dateFromFilter)
    }
    if (dateToFilter) {
      filtered = filtered.filter((t) => t.date <= dateToFilter)
    }

    // Sort
    filtered.sort((a, b) => {
      let aValue: any, bValue: any

      switch (sortBy) {
        case "date":
          aValue = new Date(a.date).getTime()
          bValue = new Date(b.date).getTime()
          break
        case "amount":
          aValue = a.amount
          bValue = b.amount
          break
        case "description":
          aValue = a.description.toLowerCase()
          bValue = b.description.toLowerCase()
          break
        default:
          aValue = a.date
          bValue = b.date
      }

      if (sortOrder === "asc") {
        return aValue > bValue ? 1 : -1
      } else {
        return aValue < bValue ? 1 : -1
      }
    })

    setFilteredTransactions(filtered)
  }

  const deleteTransaction = async (id: number) => {
    try {
      const db = await initDB()
      await db.delete("transactions", id)
      await loadTransactions()
      toast({
        title: "Transaction deleted",
        description: "Transaction has been removed successfully",
      })
    } catch (error) {
      toast({
        title: "Error deleting transaction",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const exportTransactions = () => {
    const csvContent = [
      ["Date", "Type", "Amount", "Category", "Description", "Payment Method", "Transaction ID", "Status"].join(","),
      ...filteredTransactions.map((t) =>
        [
          t.date,
          t.type,
          t.amount,
          t.category,
          `"${t.description}"`,
          t.paymentMethod || "",
          t.transactionId || "",
          t.status || "manual",
        ].join(","),
      ),
    ].join("\n")

    const blob = new Blob([csvContent], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `transactions_${new Date().toISOString().split("T")[0]}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)

    toast({
      title: "Export successful",
      description: "Transactions exported to CSV file",
    })
  }

  const clearFilters = () => {
    setSearchTerm("")
    setTypeFilter("all")
    setCategoryFilter("all")
    setDateFromFilter("")
    setDateToFilter("")
    setSortBy("date")
    setSortOrder("desc")
  }

  const toggleSort = (field: "date" | "amount" | "description") => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc")
    } else {
      setSortBy(field)
      setSortOrder("desc")
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Filter className="h-5 w-5" />
              Filters & Search
            </CardTitle>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear All
              </Button>
              <Button variant="outline" size="sm" onClick={exportTransactions}>
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="search">Search</Label>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="search"
                  placeholder="Search transactions..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="type-filter">Type</Label>
              <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as any)}>
                <SelectTrigger id="type-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="income">Income</SelectItem>
                  <SelectItem value="expense">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="category-filter">Category</Label>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger id="category-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat.charAt(0).toUpperCase() + cat.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sort-by">Sort By</Label>
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                <SelectTrigger id="sort-by">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date">Date</SelectItem>
                  <SelectItem value="amount">Amount</SelectItem>
                  <SelectItem value="description">Description</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="date-from">From Date</Label>
              <Input
                id="date-from"
                type="date"
                value={dateFromFilter}
                onChange={(e) => setDateFromFilter(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="date-to">To Date</Label>
              <Input id="date-to" type="date" value={dateToFilter} onChange={(e) => setDateToFilter(e.target.value)} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Transaction History</CardTitle>
              <CardDescription>
                Showing {filteredTransactions.length} of {transactions.length} transactions
              </CardDescription>
            </div>
            <Badge variant="outline">
              Total: ₹
              {filteredTransactions
                .reduce((sum, t) => sum + (t.type === "income" ? t.amount : -t.amount), 0)
                .toFixed(2)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {filteredTransactions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No transactions found matching your filters.</div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-3 py-3 text-left">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleSort("date")}
                        className="h-auto p-0 font-medium"
                      >
                        Date
                        <ArrowUpDown className="ml-2 h-3 w-3" />
                      </Button>
                    </th>
                    <th className="px-3 py-3 text-left">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleSort("description")}
                        className="h-auto p-0 font-medium"
                      >
                        Description
                        <ArrowUpDown className="ml-2 h-3 w-3" />
                      </Button>
                    </th>
                    <th className="px-3 py-3 text-left">Category</th>
                    <th className="px-3 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleSort("amount")}
                        className="h-auto p-0 font-medium"
                      >
                        Amount
                        <ArrowUpDown className="ml-2 h-3 w-3" />
                      </Button>
                    </th>
                    <th className="px-3 py-3 text-center">Status</th>
                    <th className="px-3 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.map((transaction) => (
                    <tr key={transaction.id} className="border-t">
                      <td className="px-3 py-3">
                        <div className="flex flex-col">
                          <span>{new Date(transaction.date).toLocaleDateString()}</span>
                          {transaction.transactionId && (
                            <span className="text-xs text-muted-foreground font-mono">{transaction.transactionId}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col">
                          <span className="font-medium">{transaction.description}</span>
                          {transaction.merchantName && (
                            <span className="text-xs text-muted-foreground">{transaction.merchantName}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant="outline" className="capitalize">
                          {transaction.category}
                        </Badge>
                      </td>
                      <td
                        className={cn(
                          "px-3 py-3 text-right font-medium",
                          transaction.type === "income" ? "text-green-600" : "text-red-600",
                        )}
                      >
                        {transaction.type === "income" ? "+" : "-"}₹{transaction.amount.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {transaction.status === "completed" ? (
                          <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Completed</Badge>
                        ) : (
                          <Badge variant="secondary">Manual</Badge>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteTransaction(transaction.id)}
                            className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span className="sr-only">Delete transaction</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
