"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Edit2Icon, PlusIcon, Trash2Icon, IndianRupee } from "lucide-react"
import { initDB } from "@/lib/db"
import { formatCurrency } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"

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

export default function BudgetSettings() {
  const [budgets, setBudgets] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [formData, setFormData] = useState({
    id: null,
    category: "",
    limit: "",
    period: "monthly",
  })
  const [isEditing, setIsEditing] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    loadBudgets()
  }, [])

  async function loadBudgets() {
    try {
      setIsLoading(true)
      const db = await initDB()
      const data = await db.getAll("budgets")
      setBudgets(data)
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load budgets",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData({
      ...formData,
      [name]: value,
    })
  }

  const handleSelectChange = (name, value) => {
    setFormData({
      ...formData,
      [name]: value,
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!formData.category || !formData.limit || !formData.period) {
      toast({
        title: "Missing fields",
        description: "Please fill in all required fields",
        variant: "destructive",
      })
      return
    }

    try {
      const db = await initDB()

      // Check if budget for this category already exists
      if (!isEditing) {
        const existingBudgets = await db.getAll("budgets")
        const existingBudget = existingBudgets.find((b) => b.category === formData.category)

        if (existingBudget) {
          toast({
            title: "Budget already exists",
            description: `A budget for ${categories.find((c) => c.value === formData.category)?.label || formData.category} already exists`,
            variant: "destructive",
          })
          return
        }
      }

      const budgetData = {
        category: formData.category,
        limit: Number(formData.limit),
        period: formData.period,
      }

      if (isEditing && formData.id) {
        await db.update("budgets", { ...budgetData, id: formData.id })
        toast({
          title: "Budget updated",
          description: "Your budget has been updated successfully",
        })
      } else {
        await db.add("budgets", budgetData)
        toast({
          title: "Budget added",
          description: "Your budget has been added successfully",
        })
      }

      // Reset form and reload budgets
      resetForm()
      loadBudgets()
    } catch (error) {
      toast({
        title: "Error",
        description: "There was an error saving your budget",
        variant: "destructive",
      })
    }
  }

  const handleEdit = (budget) => {
    setFormData({
      id: budget.id,
      category: budget.category,
      limit: budget.limit,
      period: budget.period,
    })
    setIsEditing(true)
  }

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this budget?")) {
      try {
        const db = await initDB()
        await db.delete("budgets", id)
        toast({
          title: "Budget deleted",
          description: "The budget has been deleted successfully",
        })
        loadBudgets()
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to delete budget",
          variant: "destructive",
        })
      }
    }
  }

  const resetForm = () => {
    setFormData({
      id: null,
      category: "",
      limit: "",
      period: "monthly",
    })
    setIsEditing(false)
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="card-hover">
        <CardHeader>
          <CardTitle>{isEditing ? "Edit Budget" : "Add Budget"}</CardTitle>
          <CardDescription>
            {isEditing
              ? "Update your budget settings"
              : "Set spending limits for different categories in Indian Rupees (₹)"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Select
                value={formData.category}
                onValueChange={(value) => handleSelectChange("category", value)}
                disabled={isEditing}
              >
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
              <Label htmlFor="limit">Budget Limit</Label>
              <Input
                id="limit"
                name="limit"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={formData.limit}
                onChange={handleInputChange}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="period">Budget Period</Label>
              <Select value={formData.period} onValueChange={(value) => handleSelectChange("period", value)}>
                <SelectTrigger id="period">
                  <SelectValue placeholder="Select period" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="yearly">Yearly</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                {isEditing ? "Update Budget" : "Add Budget"}
              </Button>
              {isEditing && (
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="card-hover">
        <CardHeader>
          <CardTitle>Your Budgets</CardTitle>
          <CardDescription>Manage your spending limits in Indian Rupees (₹)</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex h-64 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
            </div>
          ) : budgets.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <PlusIcon className="mb-2 h-10 w-10 text-muted-foreground" />
              <h3 className="text-lg font-medium">No budgets set</h3>
              <p className="text-sm text-muted-foreground">Add your first budget to start tracking your spending</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead className="text-right">Limit</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {budgets.map((budget) => (
                    <TableRow key={budget.id}>
                      <TableCell>
                        {categories.find((c) => c.value === budget.category)?.label || budget.category}
                      </TableCell>
                      <TableCell className="capitalize">{budget.period}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end">
                          <IndianRupee className="mr-1 h-3 w-3" />
                          {formatCurrency(budget.limit)}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end space-x-2">
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(budget)}>
                            <Edit2Icon className="h-4 w-4" />
                            <span className="sr-only">Edit</span>
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleDelete(budget.id)}>
                            <Trash2Icon className="h-4 w-4" />
                            <span className="sr-only">Delete</span>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
