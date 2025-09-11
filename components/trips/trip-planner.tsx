"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { useToast } from "@/hooks/use-toast"
import { initDB } from "@/lib/db"
import {
  Users,
  Plus,
  MessageCircle,
  Receipt,
  Calculator,
  History,
  UserPlus,
  Copy,
  Edit,
  Trash2,
  LogOut,
  IndianRupee,
  Send,
  Smartphone,
  Building2,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface Group {
  id: number
  name: string
  code: string
  description: string
  createdBy: string
  createdAt: string
  isActive: boolean
}

interface GroupMember {
  id: number
  groupId: number
  userId: string
  userName: string
  joinedAt: string
  leftAt?: string
  isActive: boolean
}

interface GroupMessage {
  id: number
  groupId: number
  userId: string
  userName: string
  message: string
  createdAt: string
}

interface GroupExpense {
  id: number
  groupId: number
  description: string
  amount: number
  payerId: string
  payerName: string
  splitAmong: string[]
  date: string
  createdAt: string
}

interface GroupSettlement {
  id: number
  groupId: number
  fromId: string
  fromName: string
  toId: string
  toName: string
  amount: number
  method: "cash" | "upi" | "bank"
  date: string
  createdAt: string
}

interface TripPlannerProps {
  userId?: string
  userName?: string
}

export default function TripPlanner({ userId = "user1", userName = "You" }: TripPlannerProps) {
  const { toast } = useToast()
  const [activeTab, setActiveTab] = useState<"groups" | "create" | "join" | "history">("groups")
  const [groups, setGroups] = useState<Group[]>([])
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null)
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([])
  const [groupMessages, setGroupMessages] = useState<GroupMessage[]>([])
  const [groupExpenses, setGroupExpenses] = useState<GroupExpense[]>([])
  const [groupSettlements, setGroupSettlements] = useState<GroupSettlement[]>([])
  const [groupHistory, setGroupHistory] = useState<Group[]>([])

  // Form states
  const [newGroupName, setNewGroupName] = useState("")
  const [newGroupDescription, setNewGroupDescription] = useState("")
  const [joinCode, setJoinCode] = useState("")
  const [newMessage, setNewMessage] = useState("")
  const [newExpenseDescription, setNewExpenseDescription] = useState("")
  const [newExpenseAmount, setNewExpenseAmount] = useState("")
  const [editingGroupName, setEditingGroupName] = useState("")
  const [isEditingGroup, setIsEditingGroup] = useState(false)

  useEffect(() => {
    loadGroups()
    loadGroupHistory()
  }, [])

  useEffect(() => {
    if (selectedGroup) {
      loadGroupData(selectedGroup.id)
    }
  }, [selectedGroup])

  const loadGroups = async () => {
    try {
      const db = await initDB()
      const allGroups = await db.getAll("groups")
      const activeGroups = allGroups.filter((g: Group) => g.isActive)
      setGroups(activeGroups)
    } catch (error) {
      toast({
        title: "Error loading groups",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const loadGroupHistory = async () => {
    try {
      const db = await initDB()
      const allGroups = await db.getAll("groups")
      const allMembers = await db.getAll("group_members")

      const userLeftGroups = allGroups.filter((g: Group) => {
        const membership = allMembers.find((m: GroupMember) => m.groupId === g.id && m.userId === userId && m.leftAt)
        return membership
      })

      setGroupHistory(userLeftGroups)
    } catch (error) {
      console.error("Error loading group history:", error)
    }
  }

  const loadGroupData = async (groupId: number) => {
    try {
      const db = await initDB()
      const [members, messages, expenses, settlements] = await Promise.all([
        db.getAll("group_members"),
        db.getAll("group_messages"),
        db.getAll("group_expenses"),
        db.getAll("group_settlements"),
      ])

      setGroupMembers(members.filter((m: GroupMember) => m.groupId === groupId && m.isActive))
      setGroupMessages(messages.filter((m: GroupMessage) => m.groupId === groupId))
      setGroupExpenses(expenses.filter((e: GroupExpense) => e.groupId === groupId))
      setGroupSettlements(settlements.filter((s: GroupSettlement) => s.groupId === groupId))
    } catch (error) {
      toast({
        title: "Error loading group data",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const generateGroupCode = () => {
    return Math.random().toString(36).substr(2, 8).toUpperCase()
  }

  const createGroup = async () => {
    if (!newGroupName.trim()) {
      toast({ title: "Enter group name", variant: "destructive" })
      return
    }

    try {
      const db = await initDB()
      const code = generateGroupCode()

      const groupId = await db.add("groups", {
        name: newGroupName,
        code,
        description: newGroupDescription,
        createdBy: userId,
        createdAt: new Date().toISOString(),
        isActive: true,
      })

      await db.add("group_members", {
        groupId,
        userId,
        userName,
        joinedAt: new Date().toISOString(),
        isActive: true,
      })

      toast({
        title: "Group created",
        description: `Group "${newGroupName}" created with code: ${code}`,
      })

      setNewGroupName("")
      setNewGroupDescription("")
      await loadGroups()
      setActiveTab("groups")
    } catch (error) {
      toast({
        title: "Error creating group",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const joinGroup = async () => {
    if (!joinCode.trim()) {
      toast({ title: "Enter join code", variant: "destructive" })
      return
    }

    try {
      const db = await initDB()
      const allGroups = await db.getAll("groups")
      const group = allGroups.find((g: Group) => g.code === joinCode.toUpperCase() && g.isActive)

      if (!group) {
        toast({ title: "Invalid join code", variant: "destructive" })
        return
      }

      const allMembers = await db.getAll("group_members")
      const existingMember = allMembers.find(
        (m: GroupMember) => m.groupId === group.id && m.userId === userId && m.isActive,
      )

      if (existingMember) {
        toast({ title: "Already a member", description: "You're already in this group" })
        return
      }

      await db.add("group_members", {
        groupId: group.id,
        userId,
        userName,
        joinedAt: new Date().toISOString(),
        isActive: true,
      })

      toast({
        title: "Joined group",
        description: `Welcome to "${group.name}"!`,
      })

      setJoinCode("")
      await loadGroups()
      setActiveTab("groups")
    } catch (error) {
      toast({
        title: "Error joining group",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedGroup) return

    try {
      const db = await initDB()
      await db.add("group_messages", {
        groupId: selectedGroup.id,
        userId,
        userName,
        message: newMessage,
        createdAt: new Date().toISOString(),
      })

      setNewMessage("")
      await loadGroupData(selectedGroup.id)
    } catch (error) {
      toast({
        title: "Error sending message",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const addExpense = async () => {
    if (!newExpenseDescription.trim() || !newExpenseAmount || !selectedGroup) {
      toast({ title: "Fill all expense details", variant: "destructive" })
      return
    }

    try {
      const db = await initDB()
      const splitAmong = groupMembers.map((m) => m.userId)

      await db.add("group_expenses", {
        groupId: selectedGroup.id,
        description: newExpenseDescription,
        amount: Number(newExpenseAmount),
        payerId: userId,
        payerName: userName,
        splitAmong,
        date: new Date().toISOString().split("T")[0],
        createdAt: new Date().toISOString(),
      })

      toast({
        title: "Expense added",
        description: `₹${newExpenseAmount} for ${newExpenseDescription}`,
      })

      setNewExpenseDescription("")
      setNewExpenseAmount("")
      await loadGroupData(selectedGroup.id)
    } catch (error) {
      toast({
        title: "Error adding expense",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const settleUp = async (fromId: string, toId: string, amount: number, method: "cash" | "upi" | "bank") => {
    if (!selectedGroup) return

    try {
      const db = await initDB()
      const fromMember = groupMembers.find((m) => m.userId === fromId)
      const toMember = groupMembers.find((m) => m.userId === toId)

      await db.add("group_settlements", {
        groupId: selectedGroup.id,
        fromId,
        fromName: fromMember?.userName || "Unknown",
        toId,
        toName: toMember?.userName || "Unknown",
        amount,
        method,
        date: new Date().toISOString().split("T")[0],
        createdAt: new Date().toISOString(),
      })

      toast({
        title: "Settlement recorded",
        description: `₹${amount} settled via ${method}`,
      })

      await loadGroupData(selectedGroup.id)
    } catch (error) {
      toast({
        title: "Error recording settlement",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const renameGroup = async () => {
    if (!editingGroupName.trim() || !selectedGroup) return

    try {
      const db = await initDB()
      await db.update("groups", {
        ...selectedGroup,
        name: editingGroupName,
      })

      toast({
        title: "Group renamed",
        description: `Group renamed to "${editingGroupName}"`,
      })

      setIsEditingGroup(false)
      setEditingGroupName("")
      await loadGroups()
      setSelectedGroup({ ...selectedGroup, name: editingGroupName })
    } catch (error) {
      toast({
        title: "Error renaming group",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const deleteGroup = async () => {
    if (!selectedGroup) return

    try {
      const db = await initDB()
      await db.update("groups", {
        ...selectedGroup,
        isActive: false,
      })

      toast({
        title: "Group deleted",
        description: "Group has been deleted successfully",
      })

      setSelectedGroup(null)
      await loadGroups()
      setActiveTab("groups")
    } catch (error) {
      toast({
        title: "Error deleting group",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const leaveGroup = async () => {
    if (!selectedGroup) return

    try {
      const db = await initDB()
      const allMembers = await db.getAll("group_members")
      const membership = allMembers.find(
        (m: GroupMember) => m.groupId === selectedGroup.id && m.userId === userId && m.isActive,
      )

      if (membership) {
        await db.update("group_members", {
          ...membership,
          isActive: false,
          leftAt: new Date().toISOString(),
        })
      }

      toast({
        title: "Left group",
        description: `You left "${selectedGroup.name}"`,
      })

      setSelectedGroup(null)
      await loadGroups()
      await loadGroupHistory()
      setActiveTab("groups")
    } catch (error) {
      toast({
        title: "Error leaving group",
        description: "Please try again.",
        variant: "destructive",
      })
    }
  }

  const calculateBalances = () => {
    const balances: Record<string, number> = {}

    // Initialize balances
    groupMembers.forEach((member) => {
      balances[member.userId] = 0
    })

    // Calculate from expenses
    groupExpenses.forEach((expense) => {
      const sharePerPerson = expense.amount / expense.splitAmong.length

      // Payer gets credit
      balances[expense.payerId] += expense.amount

      // Everyone who splits pays their share
      expense.splitAmong.forEach((memberId) => {
        balances[memberId] -= sharePerPerson
      })
    })

    // Subtract settlements
    groupSettlements.forEach((settlement) => {
      balances[settlement.fromId] += settlement.amount
      balances[settlement.toId] -= settlement.amount
    })

    return balances
  }

  const getSuggestedSettlements = () => {
    const balances = calculateBalances()
    const debtors: { id: string; amount: number }[] = []
    const creditors: { id: string; amount: number }[] = []

    Object.entries(balances).forEach(([userId, balance]) => {
      const roundedBalance = Math.round(balance * 100) / 100
      if (roundedBalance < -0.01) {
        debtors.push({ id: userId, amount: -roundedBalance })
      } else if (roundedBalance > 0.01) {
        creditors.push({ id: userId, amount: roundedBalance })
      }
    })

    const suggestions: { from: string; to: string; amount: number }[] = []
    let i = 0,
      j = 0

    while (i < debtors.length && j < creditors.length) {
      const payAmount = Math.min(debtors[i].amount, creditors[j].amount)
      suggestions.push({
        from: debtors[i].id,
        to: creditors[j].id,
        amount: Math.round(payAmount * 100) / 100,
      })

      debtors[i].amount -= payAmount
      creditors[j].amount -= payAmount

      if (debtors[i].amount < 0.01) i++
      if (creditors[j].amount < 0.01) j++
    }

    return suggestions
  }

  const copyGroupCode = (code: string) => {
    navigator.clipboard.writeText(code)
    toast({ title: "Code copied", description: "Group code copied to clipboard" })
  }

  if (selectedGroup) {
    const balances = calculateBalances()
    const suggestions = getSuggestedSettlements()

    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Button variant="outline" onClick={() => setSelectedGroup(null)}>
                  ← Back
                </Button>
                <div>
                  {isEditingGroup ? (
                    <div className="flex items-center gap-2">
                      <Input
                        value={editingGroupName}
                        onChange={(e) => setEditingGroupName(e.target.value)}
                        placeholder="Group name"
                        className="w-48"
                      />
                      <Button size="sm" onClick={renameGroup}>
                        Save
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setIsEditingGroup(false)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <CardTitle>{selectedGroup.name}</CardTitle>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setIsEditingGroup(true)
                          setEditingGroupName(selectedGroup.name)
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  <CardDescription>
                    Code: {selectedGroup.code} • {groupMembers.length} members
                  </CardDescription>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => copyGroupCode(selectedGroup.code)}>
                  <Copy className="mr-2 h-4 w-4" />
                  Copy Code
                </Button>
                <Button variant="outline" size="sm" onClick={leaveGroup}>
                  <LogOut className="mr-2 h-4 w-4" />
                  Leave
                </Button>
                {selectedGroup.createdBy === userId && (
                  <Button variant="destructive" size="sm" onClick={deleteGroup}>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Chat */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageCircle className="h-5 w-5" />
                Group Chat
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="h-64 overflow-y-auto space-y-2 border rounded-lg p-3">
                {groupMessages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      "flex flex-col gap-1 p-2 rounded-lg max-w-[80%]",
                      message.userId === userId ? "ml-auto bg-primary text-primary-foreground" : "bg-muted",
                    )}
                  >
                    <div className="text-xs opacity-70">{message.userName}</div>
                    <div className="text-sm">{message.message}</div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Type a message..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && sendMessage()}
                />
                <Button onClick={sendMessage}>
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Expenses */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Receipt className="h-5 w-5" />
                Expenses
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Input
                  placeholder="Expense description"
                  value={newExpenseDescription}
                  onChange={(e) => setNewExpenseDescription(e.target.value)}
                />
                <div className="relative">
                  <IndianRupee className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="number"
                    placeholder="Amount"
                    value={newExpenseAmount}
                    onChange={(e) => setNewExpenseAmount(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Button onClick={addExpense} className="w-full">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Expense
                </Button>
              </div>

              <Separator />

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {groupExpenses.map((expense) => (
                  <div key={expense.id} className="p-3 border rounded-lg">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="font-medium">{expense.description}</div>
                        <div className="text-sm text-muted-foreground">Paid by {expense.payerName}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold">₹{expense.amount}</div>
                        <div className="text-xs text-muted-foreground">
                          ₹{(expense.amount / expense.splitAmong.length).toFixed(2)} each
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Balances & Settlements */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="h-5 w-5" />
                Balances & Settlements
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <h4 className="font-medium">Current Balances</h4>
                {groupMembers.map((member) => {
                  const balance = balances[member.userId] || 0
                  const roundedBalance = Math.round(balance * 100) / 100
                  return (
                    <div key={member.userId} className="flex justify-between items-center">
                      <span className="text-sm">{member.userName}</span>
                      <span
                        className={cn(
                          "text-sm font-medium",
                          roundedBalance > 0.01
                            ? "text-green-600"
                            : roundedBalance < -0.01
                              ? "text-red-600"
                              : "text-muted-foreground",
                        )}
                      >
                        {roundedBalance > 0.01 ? "+" : ""}₹{Math.abs(roundedBalance).toFixed(2)}
                      </span>
                    </div>
                  )
                })}
              </div>

              <Separator />

              <div className="space-y-2">
                <h4 className="font-medium">Suggested Settlements</h4>
                {suggestions.length === 0 ? (
                  <div className="text-sm text-muted-foreground text-center py-4">Everyone is settled up! 🎉</div>
                ) : (
                  suggestions.map((suggestion, index) => {
                    const fromMember = groupMembers.find((m) => m.userId === suggestion.from)
                    const toMember = groupMembers.find((m) => m.userId === suggestion.to)
                    return (
                      <div key={index} className="p-3 border rounded-lg">
                        <div className="text-sm mb-2">
                          <strong>{fromMember?.userName}</strong> owes <strong>{toMember?.userName}</strong>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">₹{suggestion.amount.toFixed(2)}</span>
                          <div className="flex gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => settleUp(suggestion.from, suggestion.to, suggestion.amount, "cash")}
                            >
                              Cash
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => settleUp(suggestion.from, suggestion.to, suggestion.amount, "upi")}
                            >
                              <Smartphone className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => settleUp(suggestion.from, suggestion.to, suggestion.amount, "bank")}
                            >
                              <Building2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button variant={activeTab === "groups" ? "default" : "outline"} onClick={() => setActiveTab("groups")}>
          <Users className="mr-2 h-4 w-4" />
          My Groups
        </Button>
        <Button variant={activeTab === "create" ? "default" : "outline"} onClick={() => setActiveTab("create")}>
          <Plus className="mr-2 h-4 w-4" />
          Create Group
        </Button>
        <Button variant={activeTab === "join" ? "default" : "outline"} onClick={() => setActiveTab("join")}>
          <UserPlus className="mr-2 h-4 w-4" />
          Join Group
        </Button>
        <Button variant={activeTab === "history" ? "default" : "outline"} onClick={() => setActiveTab("history")}>
          <History className="mr-2 h-4 w-4" />
          History
        </Button>
      </div>

      {activeTab === "groups" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {groups.length === 0 ? (
            <Card className="col-span-full">
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Users className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No Groups Yet</h3>
                <p className="text-muted-foreground text-center mb-4">
                  Create a new group or join an existing one to get started.
                </p>
                <div className="flex gap-2">
                  <Button onClick={() => setActiveTab("create")}>Create Group</Button>
                  <Button variant="outline" onClick={() => setActiveTab("join")}>
                    Join Group
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            groups.map((group) => (
              <Card key={group.id} className="cursor-pointer hover:shadow-md transition-shadow">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">{group.name}</CardTitle>
                    <Badge variant="outline">{group.code}</Badge>
                  </div>
                  <CardDescription>{group.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-muted-foreground">
                      Created {new Date(group.createdAt).toLocaleDateString()}
                    </div>
                    <Button onClick={() => setSelectedGroup(group)}>Open</Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {activeTab === "create" && (
        <Card className="max-w-md mx-auto">
          <CardHeader>
            <CardTitle>Create New Group</CardTitle>
            <CardDescription>Start a new trip or expense group</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="group-name">Group Name *</Label>
              <Input
                id="group-name"
                placeholder="e.g., Goa Trip 2024"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-description">Description (Optional)</Label>
              <Textarea
                id="group-description"
                placeholder="Brief description of the trip or group"
                value={newGroupDescription}
                onChange={(e) => setNewGroupDescription(e.target.value)}
              />
            </div>
            <Button onClick={createGroup} className="w-full">
              Create Group
            </Button>
          </CardContent>
        </Card>
      )}

      {activeTab === "join" && (
        <Card className="max-w-md mx-auto">
          <CardHeader>
            <CardTitle>Join Existing Group</CardTitle>
            <CardDescription>Enter the group code to join</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="join-code">Group Code *</Label>
              <Input
                id="join-code"
                placeholder="e.g., ABC12345"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              />
            </div>
            <Button onClick={joinGroup} className="w-full">
              Join Group
            </Button>
          </CardContent>
        </Card>
      )}

      {activeTab === "history" && (
        <Card>
          <CardHeader>
            <CardTitle>Group History</CardTitle>
            <CardDescription>Groups you've left and your final balances</CardDescription>
          </CardHeader>
          <CardContent>
            {groupHistory.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">No group history yet.</div>
            ) : (
              <div className="space-y-4">
                {groupHistory.map((group) => (
                  <div key={group.id} className="p-4 border rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium">{group.name}</h4>
                        <p className="text-sm text-muted-foreground">
                          Code: {group.code} • Left on {new Date(group.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <Badge variant="secondary">Left</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
