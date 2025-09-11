"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/hooks/use-toast"
import { initDB } from "@/lib/db"
import { formatCurrency } from "@/lib/utils"
import { Plus, CreditCard, Wallet, Landmark, Trash2, Star, StarOff, Pencil } from "lucide-react"
import { Badge } from "@/components/ui/badge"

interface Account {
  id?: number
  userId: string
  name: string
  type: string
  balance: number
  isDefault: boolean
  createdAt: string
}

interface AccountManagerProps {
  userId: string
  onAccountChange: (accountId: number) => void
}

export function AccountManager({ userId, onAccountChange }: AccountManagerProps) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [selectedAccount, setSelectedAccount] = useState<number | null>(null)
  const [formData, setFormData] = useState({
    name: "",
    type: "savings",
    balance: "0",
    isDefault: false,
  })
  const [isEditing, setIsEditing] = useState(false)
  const { toast } = useToast()

  const accountTypes = [
    { value: "savings", label: "Savings Account", icon: Wallet },
    { value: "checking", label: "Checking Account", icon: CreditCard },
    { value: "credit", label: "Credit Card", icon: CreditCard },
    { value: "investment", label: "Investment Account", icon: Landmark },
    { value: "cash", label: "Cash", icon: Wallet },
  ]

  useEffect(() => {
    loadAccounts()
  }, [userId])

  async function loadAccounts() {
    try {
      setIsLoading(true)
      const db = await initDB()
      const allAccounts = await db.getAll("accounts")
      const userAccounts = allAccounts.filter((account: Account) => account.userId === userId)

      setAccounts(userAccounts)

      // Set the default account as selected
      const defaultAccount = userAccounts.find((account: Account) => account.isDefault)
      if (defaultAccount) {
        setSelectedAccount(defaultAccount.id || null)
        onAccountChange(defaultAccount.id || 0)
      } else if (userAccounts.length > 0) {
        setSelectedAccount(userAccounts[0].id || null)
        onAccountChange(userAccounts[0].id || 0)
      }
    } catch (error) {
      console.error("Error loading accounts:", error)
      toast({
        title: "Error",
        description: "Failed to load accounts",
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
      [name]: value,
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
      isDefault: checked,
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    try {
      const db = await initDB()

      const accountData = {
        userId,
        name: formData.name,
        type: formData.type,
        balance: Number.parseFloat(formData.balance),
        isDefault: formData.isDefault,
        createdAt: new Date().toISOString(),
      }

      if (isEditing && selectedAccount !== null) {
        // Update existing account
        await db.update("accounts", { ...accountData, id: selectedAccount })

        // If this account is set as default, update other accounts
        if (formData.isDefault) {
          const otherAccounts = accounts.filter((acc) => acc.id !== selectedAccount && acc.isDefault)
          for (const account of otherAccounts) {
            await db.update("accounts", { ...account, isDefault: false })
          }
        }

        toast({
          title: "Account updated",
          description: "Your account has been updated successfully",
        })
      } else {
        // Add new account

        // If this account is set as default, update other accounts
        if (formData.isDefault) {
          const defaultAccounts = accounts.filter((acc) => acc.isDefault)
          for (const account of defaultAccounts) {
            await db.update("accounts", { ...account, isDefault: false })
          }
        }

        // Add the new account
        const newAccountId = await db.add("accounts", accountData)

        // If this is the first account, set it as selected
        if (accounts.length === 0) {
          setSelectedAccount(newAccountId)
          onAccountChange(newAccountId)
        }

        toast({
          title: "Account added",
          description: "Your account has been added successfully",
        })
      }

      // Reset form
      setFormData({
        name: "",
        type: "savings",
        balance: "0",
        isDefault: false,
      })
      setFormOpen(false)
      setIsEditing(false)

      // Reload accounts
      loadAccounts()
    } catch (error) {
      console.error("Error saving account:", error)
      toast({
        title: "Error",
        description: "Failed to save account",
        variant: "destructive",
      })
    }
  }

  const handleEdit = (account: Account) => {
    setFormData({
      name: account.name,
      type: account.type,
      balance: account.balance.toString(),
      isDefault: account.isDefault,
    })
    setIsEditing(true)
    setFormOpen(true)
  }

  const handleDelete = async (accountId: number) => {
    if (accounts.length === 1) {
      toast({
        title: "Cannot delete",
        description: "You must have at least one account",
        variant: "destructive",
      })
      return
    }

    if (window.confirm("Are you sure you want to delete this account?")) {
      try {
        const db = await initDB()

        // Check if this is the default account
        const isDefault = accounts.find((acc) => acc.id === accountId)?.isDefault

        await db.delete("accounts", accountId)

        // If this was the default account, set another account as default
        if (isDefault && accounts.length > 1) {
          const remainingAccounts = accounts.filter((acc) => acc.id !== accountId)
          const newDefault = remainingAccounts[0]
          await db.update("accounts", { ...newDefault, isDefault: true })
        }

        toast({
          title: "Account deleted",
          description: "Your account has been deleted successfully",
        })

        // Reload accounts
        loadAccounts()
      } catch (error) {
        console.error("Error deleting account:", error)
        toast({
          title: "Error",
          description: "Failed to delete account",
          variant: "destructive",
        })
      }
    }
  }

  const handleSelectAccount = (accountId: number) => {
    setSelectedAccount(accountId)
    onAccountChange(accountId)
  }

  const handleSetAsDefault = async (accountId: number) => {
    try {
      const db = await initDB()

      // Update all accounts to not be default
      for (const account of accounts) {
        if (account.isDefault) {
          await db.update("accounts", { ...account, isDefault: false })
        }
      }

      // Set the selected account as default
      const selectedAccount = accounts.find((acc) => acc.id === accountId)
      if (selectedAccount) {
        await db.update("accounts", { ...selectedAccount, isDefault: true })
      }

      toast({
        title: "Default account updated",
        description: "Your default account has been updated successfully",
      })

      // Reload accounts
      loadAccounts()
    } catch (error) {
      console.error("Error updating default account:", error)
      toast({
        title: "Error",
        description: "Failed to update default account",
        variant: "destructive",
      })
    }
  }

  const getAccountIcon = (type: string) => {
    const accountType = accountTypes.find((t) => t.value === type)
    const Icon = accountType?.icon || Wallet
    return <Icon className="h-4 w-4" />
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle>Your Accounts</CardTitle>
          <CardDescription>Manage your financial accounts</CardDescription>
        </div>
        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogTrigger asChild>
            <Button
              className="flex items-center gap-1"
              onClick={() => {
                setFormData({
                  name: "",
                  type: "savings",
                  balance: "0",
                  isDefault: false,
                })
                setIsEditing(false)
              }}
            >
              <Plus className="h-4 w-4" />
              Add Account
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{isEditing ? "Edit Account" : "Add New Account"}</DialogTitle>
              <DialogDescription>
                {isEditing ? "Update your account details below" : "Create a new account to track your finances"}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Account Name</Label>
                <Input
                  id="name"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  placeholder="e.g., Main Savings"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="type">Account Type</Label>
                <Select value={formData.type} onValueChange={(value) => handleSelectChange("type", value)}>
                  <SelectTrigger id="type">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {accountTypes.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        <div className="flex items-center gap-2">
                          {getAccountIcon(type.value)}
                          <span>{type.label}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="balance">Initial Balance</Label>
                <Input
                  id="balance"
                  name="balance"
                  type="number"
                  step="0.01"
                  value={formData.balance}
                  onChange={handleInputChange}
                  placeholder="0.00"
                  required
                />
              </div>

              <div className="flex items-center justify-between">
                <Label htmlFor="default-account">Set as default account</Label>
                <Switch id="default-account" checked={formData.isDefault} onCheckedChange={handleSwitchChange} />
              </div>

              <Button type="submit" className="w-full">
                {isEditing ? "Update Account" : "Add Account"}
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
        ) : accounts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Wallet className="mb-2 h-10 w-10 text-muted-foreground" />
            <h3 className="text-lg font-medium">No accounts found</h3>
            <p className="text-sm text-muted-foreground">Add your first account to get started</p>
          </div>
        ) : (
          <div className="space-y-3">
            {accounts.map((account) => (
              <div
                key={account.id}
                className={`flex items-center justify-between rounded-lg border p-3 transition-all hover:bg-muted/50 ${selectedAccount === account.id ? "border-primary bg-primary/10" : ""}`}
                onClick={() => handleSelectAccount(account.id || 0)}
              >
                <div className="flex items-center gap-3">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-full bg-primary/10`}>
                    {getAccountIcon(account.type)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{account.name}</p>
                      {account.isDefault && (
                        <Badge variant="outline" className="flex items-center gap-1 text-xs">
                          <Star className="h-3 w-3 fill-primary text-primary" />
                          Default
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground capitalize">
                      {accountTypes.find((t) => t.value === account.type)?.label || account.type}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className={`text-right ${account.balance >= 0 ? "text-green-600" : "text-red-600"}`}>
                    {formatCurrency(account.balance)}
                  </div>
                  <div className="flex gap-1">
                    {!account.isDefault && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleSetAsDefault(account.id || 0)
                        }}
                        title="Set as default"
                      >
                        <StarOff className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleEdit(account)
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDelete(account.id || 0)
                      }}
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
