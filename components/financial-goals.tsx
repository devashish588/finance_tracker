"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Edit2Icon, Trash2Icon, Target, TrendingUp, Calendar, IndianRupee, CheckCircle2 } from "lucide-react"
import { initDB } from "@/lib/db"
import { formatCurrency } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"

// Goal types
const goalTypes = [
  { value: "savings", label: "Savings Goal" },
  { value: "debt", label: "Debt Repayment" },
  { value: "purchase", label: "Major Purchase" },
  { value: "emergency", label: "Emergency Fund" },
  { value: "investment", label: "Investment Goal" },
  { value: "education", label: "Education Fund" },
  { value: "travel", label: "Travel Fund" },
  { value: "other", label: "Other Goal" },
]

export default function FinancialGoals() {
  const [goals, setGoals] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [formData, setFormData] = useState({
    id: null,
    name: "",
    type: "savings",
    targetAmount: "",
    currentAmount: "",
    deadline: "",
    notes: "",
  })
  const [isEditing, setIsEditing] = useState(false)
  const [activeTab, setActiveTab] = useState("all")
  const { toast } = useToast()

  useEffect(() => {
    loadGoals()
  }, [])

  async function loadGoals() {
    try {
      setIsLoading(true)
      const db = await initDB()

      // Check if the store exists before trying to access it
      if (Array.from(db.objectStoreNames).includes("goals")) {
        const data = await db.getAll("goals")
        setGoals(data)
      } else {
        console.log("Goals store not found in database")
        setGoals([])
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load financial goals",
        variant: "destructive",
      })
      setGoals([])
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

    if (!formData.name || !formData.targetAmount || !formData.deadline) {
      toast({
        title: "Missing fields",
        description: "Please fill in all required fields",
        variant: "destructive",
      })
      return
    }

    try {
      const db = await initDB()

      const goalData = {
        name: formData.name,
        type: formData.type,
        targetAmount: Number(formData.targetAmount),
        currentAmount: Number(formData.currentAmount || 0),
        deadline: formData.deadline,
        notes: formData.notes || "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }

      if (isEditing && formData.id) {
        await db.update("goals", { ...goalData, id: formData.id, updatedAt: new Date().toISOString() })
        toast({
          title: "Goal updated",
          description: "Your financial goal has been updated successfully",
        })
      } else {
        await db.add("goals", goalData)
        toast({
          title: "Goal added",
          description: "Your financial goal has been added successfully",
        })
      }

      // Reset form and reload goals
      resetForm()
      loadGoals()
    } catch (error) {
      toast({
        title: "Error",
        description: "There was an error saving your financial goal",
        variant: "destructive",
      })
    }
  }

  const handleEdit = (goal) => {
    setFormData({
      id: goal.id,
      name: goal.name,
      type: goal.type,
      targetAmount: goal.targetAmount,
      currentAmount: goal.currentAmount,
      deadline: goal.deadline,
      notes: goal.notes || "",
    })
    setIsEditing(true)
  }

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this financial goal?")) {
      try {
        const db = await initDB()
        await db.delete("goals", id)
        toast({
          title: "Goal deleted",
          description: "The financial goal has been deleted successfully",
        })
        loadGoals()
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to delete financial goal",
          variant: "destructive",
        })
      }
    }
  }

  const handleUpdateProgress = async (goal, newAmount) => {
    try {
      const db = await initDB()
      const updatedGoal = {
        ...goal,
        currentAmount: Number(newAmount),
        updatedAt: new Date().toISOString(),
      }
      await db.update("goals", updatedGoal)
      toast({
        title: "Progress updated",
        description: "Your goal progress has been updated successfully",
      })
      loadGoals()
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update goal progress",
        variant: "destructive",
      })
    }
  }

  const resetForm = () => {
    setFormData({
      id: null,
      name: "",
      type: "savings",
      targetAmount: "",
      currentAmount: "",
      deadline: "",
      notes: "",
    })
    setIsEditing(false)
  }

  const calculateProgress = (current, target) => {
    return Math.min(Math.round((current / target) * 100), 100)
  }

  const calculateDaysRemaining = (deadline) => {
    const today = new Date()
    const deadlineDate = new Date(deadline)
    const diffTime = deadlineDate.getTime() - today.getTime()
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    return diffDays
  }

  const getFilteredGoals = () => {
    if (activeTab === "all") return goals
    if (activeTab === "completed") return goals.filter((g) => calculateProgress(g.currentAmount, g.targetAmount) >= 100)
    if (activeTab === "inprogress") return goals.filter((g) => calculateProgress(g.currentAmount, g.targetAmount) < 100)
    return goals
  }

  const filteredGoals = getFilteredGoals()

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="card-hover">
          <CardHeader>
            <CardTitle>{isEditing ? "Edit Financial Goal" : "Add Financial Goal"}</CardTitle>
            <CardDescription>
              {isEditing ? "Update your financial goal" : "Set a new financial goal to track your progress"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Goal Name</Label>
                <Input
                  id="name"
                  name="name"
                  placeholder="e.g., New Car Fund"
                  value={formData.name}
                  onChange={handleInputChange}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="type">Goal Type</Label>
                <Select value={formData.type} onValueChange={(value) => handleSelectChange("type", value)}>
                  <SelectTrigger id="type">
                    <SelectValue placeholder="Select goal type" />
                  </SelectTrigger>
                  <SelectContent>
                    {goalTypes.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="targetAmount">Target Amount (₹)</Label>
                  <div className="relative">
                    <IndianRupee className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="targetAmount"
                      name="targetAmount"
                      type="number"
                      min="0"
                      placeholder="0.00"
                      value={formData.targetAmount}
                      onChange={handleInputChange}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="currentAmount">Current Amount (₹)</Label>
                  <div className="relative">
                    <IndianRupee className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="currentAmount"
                      name="currentAmount"
                      type="number"
                      min="0"
                      placeholder="0.00"
                      value={formData.currentAmount}
                      onChange={handleInputChange}
                      className="pl-9"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="deadline">Target Date</Label>
                <Input
                  id="deadline"
                  name="deadline"
                  type="date"
                  value={formData.deadline}
                  onChange={handleInputChange}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">Notes (Optional)</Label>
                <Input
                  id="notes"
                  name="notes"
                  placeholder="Additional notes about this goal"
                  value={formData.notes}
                  onChange={handleInputChange}
                />
              </div>

              <div className="flex gap-2">
                <Button type="submit" className="flex-1">
                  {isEditing ? "Update Goal" : "Add Goal"}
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
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Your Financial Goals</CardTitle>
                <CardDescription>Track your progress towards financial freedom</CardDescription>
              </div>
              <Target className="h-6 w-6 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="all" value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="mb-4 grid w-full grid-cols-3">
                <TabsTrigger value="all">All Goals</TabsTrigger>
                <TabsTrigger value="inprogress">In Progress</TabsTrigger>
                <TabsTrigger value="completed">Completed</TabsTrigger>
              </TabsList>

              <TabsContent value={activeTab}>
                {isLoading ? (
                  <div className="flex h-64 items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
                  </div>
                ) : filteredGoals.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center text-center">
                    <Target className="mb-2 h-10 w-10 text-muted-foreground" />
                    <h3 className="text-lg font-medium">No goals found</h3>
                    <p className="text-sm text-muted-foreground">
                      {activeTab === "all"
                        ? "Add your first financial goal to start tracking your progress"
                        : activeTab === "completed"
                          ? "You haven't completed any goals yet"
                          : "You don't have any goals in progress"}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredGoals.map((goal) => {
                      const progress = calculateProgress(goal.currentAmount, goal.targetAmount)
                      const daysRemaining = calculateDaysRemaining(goal.deadline)
                      const isCompleted = progress >= 100

                      return (
                        <div
                          key={goal.id}
                          className={`rounded-lg border p-4 transition-all hover:bg-muted/50 ${
                            isCompleted ? "border-green-500 bg-green-50 dark:bg-green-900/20" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div>
                              <h4 className="font-medium">{goal.name}</h4>
                              <p className="text-xs text-muted-foreground">
                                {goalTypes.find((t) => t.value === goal.type)?.label}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {isCompleted && (
                                <span className="flex items-center text-xs text-green-600 bg-green-100 px-2 py-1 rounded-full">
                                  <CheckCircle2 className="h-3 w-3 mr-1" />
                                  Completed
                                </span>
                              )}
                              <Dialog>
                                <DialogTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8">
                                    <Edit2Icon className="h-4 w-4" />
                                  </Button>
                                </DialogTrigger>
                                <DialogContent>
                                  <DialogHeader>
                                    <DialogTitle>Update Goal Progress</DialogTitle>
                                  </DialogHeader>
                                  <div className="space-y-4 py-4">
                                    <div className="space-y-2">
                                      <Label>Current Amount</Label>
                                      <div className="relative">
                                        <IndianRupee className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                                        <Input
                                          type="number"
                                          min="0"
                                          defaultValue={goal.currentAmount}
                                          className="pl-9"
                                          onBlur={(e) => handleUpdateProgress(goal, e.target.value)}
                                        />
                                      </div>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                      <span>Target: {formatCurrency(goal.targetAmount)}</span>
                                      <span>Current: {formatCurrency(goal.currentAmount)}</span>
                                    </div>
                                  </div>
                                </DialogContent>
                              </Dialog>
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleEdit(goal)}>
                                <Edit2Icon className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => handleDelete(goal.id)}
                              >
                                <Trash2Icon className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <div className="flex justify-between text-sm">
                              <span className="flex items-center">
                                <IndianRupee className="h-3 w-3 mr-1" />
                                {formatCurrency(goal.currentAmount)} / {formatCurrency(goal.targetAmount)}
                              </span>
                              <span>{progress}% complete</span>
                            </div>
                            <Progress value={progress} className="h-2" />
                          </div>

                          <div className="mt-3 flex justify-between text-xs text-muted-foreground">
                            <span className="flex items-center">
                              <Calendar className="h-3 w-3 mr-1" />
                              {daysRemaining > 0
                                ? `${daysRemaining} days remaining`
                                : daysRemaining === 0
                                  ? "Due today"
                                  : `${Math.abs(daysRemaining)} days overdue`}
                            </span>
                            <span className="flex items-center">
                              <TrendingUp className="h-3 w-3 mr-1" />
                              {goal.targetAmount > 0
                                ? `${formatCurrency(goal.targetAmount - goal.currentAmount)} to go`
                                : "Goal reached!"}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
