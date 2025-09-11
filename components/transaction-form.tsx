"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { initDB } from "@/lib/db"
import { useToast } from "@/hooks/use-toast"
import { IndianRupee } from "lucide-react"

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

export default function TransactionForm({ transaction = null, onSuccess = null }) {
  const [type, setType] = useState(transaction?.type || "expense")
  const [amount, setAmount] = useState(transaction?.amount || "")
  const [category, setCategory] = useState(transaction?.category || "")
  const [description, setDescription] = useState(transaction?.description || "")
  const [date, setDate] = useState(transaction?.date || new Date().toISOString().split("T")[0])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { toast } = useToast()

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!amount || !category || !description || !date) {
      toast({
        title: "Missing fields",
        description: "Please fill in all required fields",
        variant: "destructive",
      })
      return
    }

    try {
      setIsSubmitting(true)

      const newTransaction = {
        type,
        amount: Number(amount),
        category,
        description,
        date,
      }

      const db = await initDB()

      if (transaction?.id) {
        // Update existing transaction
        await db.update("transactions", { ...newTransaction, id: transaction.id })
        toast({
          title: "Transaction updated",
          description: "Your transaction has been updated successfully",
        })
      } else {
        // Add new transaction
        await db.add("transactions", newTransaction)
        toast({
          title: "Transaction added",
          description: "Your transaction has been added successfully",
        })

        // Reset form
        setType("expense")
        setAmount("")
        setCategory("")
        setDescription("")
        setDate(new Date().toISOString().split("T")[0])
      }

      if (onSuccess) {
        onSuccess()
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "There was an error saving your transaction",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="transaction-type">Transaction Type</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger id="transaction-type">
              <SelectValue placeholder="Select type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="income">Income</SelectItem>
              <SelectItem value="expense">Expense</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="amount">Amount (₹)</Label>
          <div className="relative">
            <IndianRupee className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              id="amount"
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="category">Category</Label>
          <Select value={category} onValueChange={setCategory}>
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
          <Label htmlFor="date">Date</Label>
          <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          placeholder="Enter transaction description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? (
          <>
            <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-background border-t-transparent"></div>
            {transaction?.id ? "Updating..." : "Adding..."}
          </>
        ) : transaction?.id ? (
          "Update Transaction"
        ) : (
          "Add Transaction"
        )}
      </Button>
    </form>
  )
}
