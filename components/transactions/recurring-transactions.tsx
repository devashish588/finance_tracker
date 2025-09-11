"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { formatCurrency } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"
import { initDB } from "@/lib/db"
import { Calendar, Clock, Edit, Plus, Repeat, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"

interface RecurringTransaction {
  id?: number
  userId: string
  accountId: number
  description: string
  amount: number
  category: string
  frequency: "daily" | "weekly" | "monthly" | "yearly"
  startDate: string
  endDate?: string | null
  lastProcessed?: string | null
  active: boolean
  type: "income" | "expense"
}

interface RecurringTransactionsProps {
  userId: string
  accountId: number
}

export function RecurringTransactions({ userId, accountId }: RecurringTransactionsProps) {
  const [recurringTransactions, setRecurringTransactions] = useState<RecurringTransaction[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [selectedTransaction, setSelectedTransaction] = useState<RecurringTransaction | null>(null)
  const { toast } = useToast()

  // Form state
  const [formData, setFormData] = useState<Omit<RecurringTransaction, "id">>({
    userId,
    accountId,
    description: "",
    amount: 0,
    category: "other",
    frequency: "monthly",
    startDate: new Date().toISOString().split("T")[0],
    endDate: null,
    active: true,
    type: "expense",
  })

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

  const frequencies = [
    { value: "daily", label: "Daily" },
    { value: "weekly", label: "Weekly" },
    { value: "monthly", label: "Monthly" },
    { value: "yearly", label: "Yearly" },
  ]

  useEffect(() => {
    loadRecurringTransactions()
  }, [userId, accountId])

  useEffect(() => {
    if (selectedTransaction) {
      setFormData({
        userId,
        accountId,
        description: selectedTransaction.description,
        amount: selectedTransaction.amount,
        category: selectedTransaction.category,
        frequency: selectedTransaction.frequency,
        startDate: selectedTransaction.startDate,
        endDate: selectedTransaction.endDate || null,
        active: selectedTransaction.active,
        type: selectedTransaction.type,
      })
    } else {
      setFormData({
        userId,
        accountId,
        description: "",
        amount: 0,
        category: "other",
        frequency: "monthly",
        startDate: new Date().toISOString().split("T")[0],
        endDate: null,
        active: true,
        type: "expense",
      })
    }
  }, [selectedTransaction, userId, accountId])

  async function loadRecurringTransactions() {
    try {
      setIsLoading(true)
      const db = await initDB()
      const allTransactions = await db.getAll("recurring_transactions")
      const filteredTransactions = allTransactions.filter(
        (t: RecurringTransaction) => t.userId === userId && t.accountId === accountId,
      )
      setRecurringTransactions(filteredTransactions)
    } catch (error) {
      console.error("Error loading recurring transactions:", error)
      toast({
        title: "Error",
        description: "Failed to load recurring transactions",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: name === "amount" ? Number.parseFloat(value) : value,
    }))
  }

  const handleSelectChange = (name: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))
  }

  const handleSwitchChange = (checked: boolean) => {
    setFormData((prev) => ({
      ...prev,
      active: checked,
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    try {
      const db = await initDB()

      if (selectedTransaction) {
        // Update existing transaction
        await db.update("recurring_transactions", {
          ...formData,
          id: selectedTransaction.id,
        })

        toast({
          title: "Transaction updated",
          description: "Recurring transaction has been updated",
        })
      } else {
        // Add new transaction
        await db.add("recurring_transactions", formData)

        toast({
          title: "Transaction added",
          description: "Recurring transaction has been added",
        })
      }

      // Reset and reload
      setDialogOpen(false)
      setSelectedTransaction(null)
      loadRecurringTransactions()
    } catch (error) {
      console.error("Error saving recurring transaction:", error)
      toast({
        title: "Error",
        description: "Failed to save recurring transaction",
        variant: "destructive",
      })
    }
  }

  const handleEdit = (transaction: RecurringTransaction) => {
    setSelectedTransaction(transaction)
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    if (window.confirm("Are you sure you want to delete this recurring transaction?")) {
      try {
        const db = await initDB()
        await db.delete("recurring_transactions", id)

        toast({
          title: "Transaction deleted",
          description: "Recurring transaction has been deleted",
        })

        loadRecurringTransactions()
      } catch (error) {
        console.error("Error deleting recurring transaction:", error)
        toast({
          title: "Error",
          description: "Failed to delete recurring transaction",
          variant: "destructive",
        })
      }
    }
  }

  const toggleActive = async (transaction: RecurringTransaction) => {
    try {
      const db = await initDB()
      await db.update("recurring_transactions", {
        ...transaction,
        active: !transaction.active,
      })

      toast({
        title: transaction.active ? "Transaction paused" : "Transaction activated",
        description: transaction.active
          ? "Recurring transaction has been paused"
          : "Recurring transaction has been activated",
      })

      loadRecurringTransactions()
    } catch (error) {
      console.error("Error updating recurring transaction:", error)
      toast({
        title: "Error",
        description: "Failed to update recurring transaction",
        variant: "destructive",
      })
    }
  }

  const getFrequencyLabel = (frequency: string) => {
    return frequencies.find((f) => f.value === frequency)?.label || frequency
  }

  const getNextOccurrence = (transaction: RecurringTransaction) => {
    if (!transaction.active) return "Inactive"

    const lastProcessed = transaction.lastProcessed
      ? new Date(transaction.lastProcessed)
      : new Date(transaction.startDate)

    const now = new Date()
    const nextDate = new Date(lastProcessed)

    switch (transaction.frequency) {
      case "daily":
        nextDate.setDate(nextDate.getDate() + 1)
        break
      case "weekly":
        nextDate.setDate(nextDate.getDate() + 7)
        break
      case "monthly":
        nextDate.setMonth(nextDate.getMonth() + 1)
        break
      case "yearly":
        nextDate.setFullYear(nextDate.getFullYear() + 1)
        break
    }

    if (transaction.endDate && new Date(transaction.endDate) < nextDate) {
      return "Ended"
    }

    if (nextDate < now) {
      return "Overdue"
    }

    return nextDate.toLocaleDateString()
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle>Recurring Transactions</CardTitle>
          <CardDescription>Manage your recurring income and expenses</CardDescription>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button
              className="flex items-center gap-1"
              onClick={() => {
                setSelectedTransaction(null)
              }}
            >
              <Plus className="h-4 w-4" />
              Add Recurring
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {selectedTransaction ? "Edit Recurring Transaction" : "Add Recurring Transaction"}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Input
                  id="description"
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  placeholder="e.g., Monthly Rent"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="type">Type</Label>
                  <Select value={formData.type} onValueChange={(value) => handleSelectChange("type", value)}>
                    <SelectTrigger id="type">
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="income">Income</SelectItem>
                      <SelectItem value="expense">Expense</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="amount">Amount</Label>
                  <Input
                    id="amount"
                    name="amount"
                    type="number"
                    step="0.01"
                    value={formData.amount}
                    onChange={handleInputChange}
                    placeholder="0.00"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="category">Category</Label>
                  <Select value={formData.category} onValueChange={(value) => handleSelectChange("category", value)}>
                    <SelectTrigger id="category">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat.value} value={cat.value}>
                          {cat.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="frequency">Frequency</Label>
                  <Select
                    value={formData.frequency}
                    onValueChange={(value) => handleSelectChange("frequency", value as any)}
                  >
                    <SelectTrigger id="frequency">
                      <SelectValue placeholder="Select frequency" />
                    </SelectTrigger>
                    <SelectContent>
                      {frequencies.map((freq) => (
                        <SelectItem key={freq.value} value={freq.value}>
                          {freq.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="startDate">Start Date</Label>
                  <Input
                    id="startDate"
                    name="startDate"
                    type="date"
                    value={formData.startDate}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="endDate">End Date (Optional)</Label>
                  <Input
                    id="endDate"
                    name="endDate"
                    type="date"
                    value={formData.endDate || ""}
                    onChange={handleInputChange}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <Label htmlFor="active">Active</Label>
                <Switch id="active" checked={formData.active} onCheckedChange={handleSwitchChange} />
              </div>

              <Button type="submit" className="w-full">
                {selectedTransaction ? "Update Transaction" : "Add Transaction"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex h-24 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
          </div>
        ) : recurringTransactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Repeat className="mb-2 h-10 w-10 text-muted-foreground" />
            <h3 className="text-lg font-medium">No recurring transactions</h3>
            <p className="text-sm text-muted-foreground">Add your first recurring transaction to get started</p>
          </div>
        ) : (
          <div className="space-y-3">
            {recurringTransactions.map((transaction) => (
              <div
                key={transaction.id}
                className={`flex items-center justify-between rounded-lg border p-3 transition-all hover:bg-muted/50 ${!transaction.active ? "opacity-60" : ""}`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full ${transaction.type === "income" ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"}`}
                  >
                    <Repeat className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{transaction.description}</p>
                      <Badge variant={transaction.active ? "outline" : "secondary"} className="text-xs">
                        {transaction.active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {getFrequencyLabel(transaction.frequency)}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        Next: {getNextOccurrence(transaction)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className={`text-right ${transaction.type === "income" ? "text-green-600" : "text-red-600"}`}>
                    {transaction.type === "income" ? "+" : "-"}
                    {formatCurrency(transaction.amount)}
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => toggleActive(transaction)}
                      title={transaction.active ? "Pause" : "Activate"}
                    >
                      <Switch checked={transaction.active} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleEdit(transaction)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => handleDelete(transaction.id || 0)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
