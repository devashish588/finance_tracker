"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Building,
  CreditCard,
  Link,
  RefreshCw,
  Shield,
  CheckCircle2,
  Wallet,
  Landmark,
  PiggyBank,
  CircleDollarSign,
  Trash2Icon,
} from "lucide-react"
import { initDB } from "@/lib/db"
import { useToast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/utils"

// Mock bank data
const banksList = [
  { id: "sbi", name: "State Bank of India", icon: Landmark },
  { id: "hdfc", name: "HDFC Bank", icon: Building },
  { id: "icici", name: "ICICI Bank", icon: Building },
  { id: "axis", name: "Axis Bank", icon: Building },
  { id: "pnb", name: "Punjab National Bank", icon: Landmark },
  { id: "kotak", name: "Kotak Mahindra Bank", icon: Building },
  { id: "bob", name: "Bank of Baroda", icon: Landmark },
  { id: "idfc", name: "IDFC First Bank", icon: Building },
]

// Mock credit card providers
const creditCardsList = [
  { id: "hdfc_cc", name: "HDFC Credit Card", icon: CreditCard },
  { id: "sbi_cc", name: "SBI Card", icon: CreditCard },
  { id: "icici_cc", name: "ICICI Credit Card", icon: CreditCard },
  { id: "axis_cc", name: "Axis Bank Credit Card", icon: CreditCard },
  { id: "amex", name: "American Express", icon: CreditCard },
]

// Mock investment platforms
const investmentsList = [
  { id: "zerodha", name: "Zerodha", icon: TrendingUp },
  { id: "groww", name: "Groww", icon: TrendingUp },
  { id: "upstox", name: "Upstox", icon: TrendingUp },
  { id: "angelone", name: "Angel One", icon: TrendingUp },
  { id: "icici_direct", name: "ICICI Direct", icon: TrendingUp },
]

// Mock transaction categories for auto-categorization
const transactionCategories = [
  { pattern: /restaurant|food|dining|swiggy|zomato|cafe|hotel/i, category: "food" },
  { pattern: /uber|ola|metro|petrol|fuel|parking|transport/i, category: "transportation" },
  { pattern: /rent|electricity|water|gas|maintenance|broadband|wifi/i, category: "housing" },
  { pattern: /movie|netflix|amazon prime|hotstar|entertainment|game/i, category: "entertainment" },
  { pattern: /shopping|amazon|flipkart|myntra|ajio|store|mall/i, category: "shopping" },
  { pattern: /hospital|doctor|medicine|pharmacy|medical|health/i, category: "healthcare" },
  { pattern: /school|college|course|class|tuition|education|book/i, category: "education" },
  { pattern: /salon|spa|gym|fitness|personal/i, category: "personal" },
  { pattern: /travel|hotel|flight|train|booking|trip|holiday/i, category: "travel" },
  { pattern: /salary|income|dividend|interest/i, category: "salary" },
  { pattern: /investment|mutual fund|stock|share|bond|fd|deposit/i, category: "investment" },
  { pattern: /gift|donation|charity/i, category: "gift" },
]

// Function to simulate fetching transactions from a bank
const fetchBankTransactions = (bankId) => {
  // This would be an API call in a real application
  return new Promise((resolve) => {
    setTimeout(() => {
      // Generate random transactions
      const transactions = Array.from({ length: Math.floor(Math.random() * 10) + 5 }, (_, i) => {
        const isIncome = Math.random() > 0.7
        const descriptions = isIncome
          ? ["Salary Credit", "Interest Credit", "Refund", "Cashback", "Dividend"]
          : [
              "Shopping Mall",
              "Restaurant Payment",
              "Utility Bill",
              "Fuel Payment",
              "Mobile Recharge",
              "Grocery Store",
              "Online Subscription",
              "Medical Expense",
            ]

        const description = descriptions[Math.floor(Math.random() * descriptions.length)]

        // Auto-categorize based on description
        let category = "other"
        for (const cat of transactionCategories) {
          if (cat.pattern.test(description)) {
            category = cat.category
            break
          }
        }

        return {
          id: `${bankId}_${Date.now()}_${i}`,
          type: isIncome ? "income" : "expense",
          amount: isIncome ? Math.floor(Math.random() * 50000) + 10000 : Math.floor(Math.random() * 5000) + 100,
          category,
          description,
          date: new Date(Date.now() - Math.floor(Math.random() * 30) * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
          source: bankId,
        }
      })

      resolve(transactions)
    }, 2000)
  })
}

function TrendingUp(props) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"></polyline>
      <polyline points="16 7 22 7 22 13"></polyline>
    </svg>
  )
}

export default function BankIntegration() {
  const [connectedAccounts, setConnectedAccounts] = useState([])
  const [isConnecting, setIsConnecting] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [selectedAccount, setSelectedAccount] = useState(null)
  const [formData, setFormData] = useState({
    accountType: "bank",
    institution: "",
    accountNumber: "",
    nickname: "",
    autoSync: true,
  })
  const [lastSynced, setLastSynced] = useState(null)
  const [syncedTransactions, setSyncedTransactions] = useState([])
  const { toast } = useToast()

  useEffect(() => {
    loadConnectedAccounts()
  }, [])

  async function loadConnectedAccounts() {
    try {
      const db = await initDB()

      let accounts: any[] = []
      try {
        // Attempt to read the store; if it doesn't exist yet, default to []
        accounts = (await db.getAll("connected_accounts")) ?? []
      } catch (storeErr) {
        console.warn("connected_accounts store not found or not ready, defaulting to empty list.", storeErr)
        accounts = []
      }

      setConnectedAccounts(accounts)

      if (accounts.length > 0) {
        const lastSync = Math.max(
          ...accounts.map((a: any) => new Date(a.lastSynced || 0).getTime()).filter((t: number) => !Number.isNaN(t)),
        )

        if (Number.isFinite(lastSync) && lastSync > 0) {
          setLastSynced(new Date(lastSync))
        } else {
          setLastSynced(null)
        }
      } else {
        setLastSynced(null)
      }
    } catch (error) {
      console.error("Error loading connected accounts:", error)
      setConnectedAccounts([])
      setLastSynced(null)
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

  const handleSwitchChange = (checked) => {
    setFormData({
      ...formData,
      autoSync: checked,
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!formData.institution || !formData.accountNumber) {
      toast({
        title: "Missing fields",
        description: "Please fill in all required fields",
        variant: "destructive",
      })
      return
    }

    try {
      setIsConnecting(true)

      // Simulate API connection delay
      await new Promise((resolve) => setTimeout(resolve, 2000))

      const db = await initDB()

      // Get institution details
      let institutionList
      if (formData.accountType === "bank") institutionList = banksList
      else if (formData.accountType === "credit") institutionList = creditCardsList
      else institutionList = investmentsList

      const institution = institutionList.find((i) => i.id === formData.institution)

      // Create new connected account
      const newAccount = {
        type: formData.accountType,
        institutionId: formData.institution,
        institutionName: institution.name,
        accountNumber: formData.accountNumber.replace(/\d(?=\d{4})/g, "*"), // Mask account number
        nickname: formData.nickname || institution.name,
        autoSync: formData.autoSync,
        connected: true,
        lastSynced: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      }

      const accountId = await db.add("connected_accounts", newAccount)

      // Fetch initial transactions
      await syncTransactions(accountId)

      toast({
        title: "Account connected",
        description: `${institution.name} has been connected successfully`,
      })

      // Reset form and reload accounts
      setFormData({
        accountType: "bank",
        institution: "",
        accountNumber: "",
        nickname: "",
        autoSync: true,
      })

      loadConnectedAccounts()
    } catch (error) {
      toast({
        title: "Connection failed",
        description: "There was an error connecting your account",
        variant: "destructive",
      })
    } finally {
      setIsConnecting(false)
    }
  }

  const syncTransactions = async (accountId) => {
    try {
      setIsSyncing(true)
      setSyncedTransactions([])

      const db = await initDB()

      // Get account details
      const account = accountId
        ? await db.get("connected_accounts", accountId)
        : connectedAccounts.find((a) => a.id === selectedAccount)

      if (!account) throw new Error("Account not found")

      // Fetch transactions from bank (simulated)
      const transactions = await fetchBankTransactions(account.institutionId)

      // Save transactions to database
      for (const transaction of transactions) {
        await db.add("transactions", transaction)
      }

      // Update last synced time
      account.lastSynced = new Date().toISOString()
      await db.update("connected_accounts", account)

      setLastSynced(new Date())
      setSyncedTransactions(transactions)

      // Reload accounts to update last synced time
      loadConnectedAccounts()

      toast({
        title: "Sync complete",
        description: `${transactions.length} transactions imported from ${account.institutionName}`,
      })

      return transactions
    } catch (error) {
      toast({
        title: "Sync failed",
        description: "There was an error syncing your transactions",
        variant: "destructive",
      })
      return []
    } finally {
      setIsSyncing(false)
    }
  }

  const syncAllAccounts = async () => {
    try {
      setIsSyncing(true)
      setSyncedTransactions([])

      let allTransactions = []

      // Sync each account
      for (const account of connectedAccounts) {
        const transactions = await syncTransactions(account.id)
        allTransactions = [...allTransactions, ...transactions]
      }

      setSyncedTransactions(allTransactions)

      toast({
        title: "All accounts synced",
        description: `${allTransactions.length} transactions imported from all accounts`,
      })
    } catch (error) {
      toast({
        title: "Sync failed",
        description: "There was an error syncing your accounts",
        variant: "destructive",
      })
    } finally {
      setIsSyncing(false)
    }
  }

  const disconnectAccount = async (id) => {
    if (window.confirm("Are you sure you want to disconnect this account?")) {
      try {
        const db = await initDB()
        await db.delete("connected_accounts", id)

        toast({
          title: "Account disconnected",
          description: "The account has been disconnected successfully",
        })

        loadConnectedAccounts()
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to disconnect account",
          variant: "destructive",
        })
      }
    }
  }

  const getInstitutionIcon = (type, id) => {
    let list
    if (type === "bank") list = banksList
    else if (type === "credit") list = creditCardsList
    else list = investmentsList

    const institution = list.find((i) => i.id === id)
    if (!institution) return Building

    return institution.icon
  }

  const getAccountTypeIcon = (type) => {
    switch (type) {
      case "bank":
        return Landmark
      case "credit":
        return CreditCard
      case "investment":
        return TrendingUp
      default:
        return Building
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="card-hover">
          <CardHeader>
            <CardTitle>Connect Financial Accounts</CardTitle>
            <CardDescription>Connect your bank accounts, credit cards, and investment accounts</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="accountType">Account Type</Label>
                <Select
                  value={formData.accountType}
                  onValueChange={(value) => handleSelectChange("accountType", value)}
                >
                  <SelectTrigger id="accountType">
                    <SelectValue placeholder="Select account type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bank">Bank Account</SelectItem>
                    <SelectItem value="credit">Credit Card</SelectItem>
                    <SelectItem value="investment">Investment Account</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="institution">Institution</Label>
                <Select
                  value={formData.institution}
                  onValueChange={(value) => handleSelectChange("institution", value)}
                >
                  <SelectTrigger id="institution">
                    <SelectValue placeholder="Select institution" />
                  </SelectTrigger>
                  <SelectContent>
                    {formData.accountType === "bank" &&
                      banksList.map((bank) => (
                        <SelectItem key={bank.id} value={bank.id}>
                          {bank.name}
                        </SelectItem>
                      ))}
                    {formData.accountType === "credit" &&
                      creditCardsList.map((card) => (
                        <SelectItem key={card.id} value={card.id}>
                          {card.name}
                        </SelectItem>
                      ))}
                    {formData.accountType === "investment" &&
                      investmentsList.map((inv) => (
                        <SelectItem key={inv.id} value={inv.id}>
                          {inv.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="accountNumber">Account Number / Card Number</Label>
                <Input
                  id="accountNumber"
                  name="accountNumber"
                  placeholder="Enter account or card number"
                  value={formData.accountNumber}
                  onChange={handleInputChange}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="nickname">Nickname (Optional)</Label>
                <Input
                  id="nickname"
                  name="nickname"
                  placeholder="e.g., Personal Savings"
                  value={formData.nickname}
                  onChange={handleInputChange}
                />
              </div>

              <div className="flex items-center space-x-2">
                <Switch id="autoSync" checked={formData.autoSync} onCheckedChange={handleSwitchChange} />
                <Label htmlFor="autoSync">Auto-sync transactions</Label>
              </div>

              <Alert variant="outline" className="bg-muted/50">
                <Shield className="h-4 w-4" />
                <AlertTitle>Secure Connection</AlertTitle>
                <AlertDescription>Your credentials are encrypted and never stored on our servers.</AlertDescription>
              </Alert>

              <Button type="submit" disabled={isConnecting} className="w-full">
                {isConnecting ? (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  <>
                    <Link className="mr-2 h-4 w-4" />
                    Connect Account
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="card-hover">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Connected Accounts</CardTitle>
                <CardDescription>Manage your connected financial accounts</CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={syncAllAccounts}
                disabled={isSyncing || connectedAccounts.length === 0}
              >
                <RefreshCw className={`mr-2 h-4 w-4 ${isSyncing ? "animate-spin" : ""}`} />
                Sync All
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {connectedAccounts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Wallet className="mb-2 h-10 w-10 text-muted-foreground" />
                <h3 className="text-lg font-medium">No accounts connected</h3>
                <p className="text-sm text-muted-foreground">
                  Connect your first financial account to start syncing transactions
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {lastSynced && (
                  <p className="text-xs text-muted-foreground text-center">
                    Last synced: {lastSynced.toLocaleString()}
                  </p>
                )}

                {connectedAccounts.map((account) => {
                  const Icon = getInstitutionIcon(account.type, account.institutionId)
                  const TypeIcon = getAccountTypeIcon(account.type)

                  return (
                    <div
                      key={account.id}
                      className="flex items-center justify-between rounded-lg border p-4 transition-all hover:bg-muted/50"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                          <Icon className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <h4 className="font-medium">{account.nickname || account.institutionName}</h4>
                          <div className="flex items-center text-xs text-muted-foreground">
                            <TypeIcon className="mr-1 h-3 w-3" />
                            <span>{account.accountNumber}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => {
                            setSelectedAccount(account.id)
                            syncTransactions()
                          }}
                          disabled={isSyncing}
                        >
                          <RefreshCw
                            className={`h-4 w-4 ${isSyncing && selectedAccount === account.id ? "animate-spin" : ""}`}
                          />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => disconnectAccount(account.id)}
                        >
                          <Trash2Icon className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )
                })}

                {syncedTransactions.length > 0 && (
                  <div className="mt-4 rounded-lg border p-4 bg-muted/50">
                    <div className="flex items-center gap-2 mb-2">
                      <CheckCircle2 className="h-4 w-4 text-green-500" />
                      <h4 className="font-medium">Recently Synced Transactions</h4>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-2">
                      {syncedTransactions.map((transaction) => (
                        <div
                          key={transaction.id}
                          className="flex items-center justify-between text-sm py-1 border-b border-dashed border-muted-foreground/20"
                        >
                          <div>
                            <span className="font-medium">{transaction.description}</span>
                            <div className="text-xs text-muted-foreground">
                              {new Date(transaction.date).toLocaleDateString()}
                            </div>
                          </div>
                          <div className={`${transaction.type === "income" ? "text-green-600" : "text-red-600"}`}>
                            {transaction.type === "income" ? "+" : "-"}
                            {formatCurrency(transaction.amount)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Auto-Categorization Rules</CardTitle>
          <CardDescription>Customize how your transactions are automatically categorized</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="rules">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="rules">Categorization Rules</TabsTrigger>
              <TabsTrigger value="examples">Example Matches</TabsTrigger>
            </TabsList>

            <TabsContent value="rules" className="space-y-4 pt-4">
              <Alert variant="default" className="bg-primary/10">
                <CircleDollarSign className="h-4 w-4" />
                <AlertTitle>Automatic Categorization</AlertTitle>
                <AlertDescription>
                  Transactions are automatically categorized based on their description using pattern matching. The
                  system will analyze transaction descriptions and assign categories accordingly.
                </AlertDescription>
              </Alert>

              <div className="space-y-4">
                {transactionCategories.map((rule, index) => (
                  <div key={index} className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <h4 className="font-medium capitalize">{rule.category}</h4>
                      <p className="text-xs text-muted-foreground">
                        Pattern: {rule.pattern.toString().replace(/^\/|\/i$/g, "")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="sm">
                        Edit
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="examples" className="pt-4">
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <h3 className="font-medium mb-2">Example Descriptions</h3>
                    <div className="space-y-2">
                      <div className="rounded-lg border p-3">
                        <p className="font-medium">Swiggy Order #12345</p>
                        <p className="text-xs text-green-600">Categorized as: Food & Dining</p>
                      </div>
                      <div className="rounded-lg border p-3">
                        <p className="font-medium">UBER TRIP 9876</p>
                        <p className="text-xs text-green-600">Categorized as: Transportation</p>
                      </div>
                      <div className="rounded-lg border p-3">
                        <p className="font-medium">AMAZON.IN PAYMENT</p>
                        <p className="text-xs text-green-600">Categorized as: Shopping</p>
                      </div>
                      <div className="rounded-lg border p-3">
                        <p className="font-medium">NETFLIX SUBSCRIPTION</p>
                        <p className="text-xs text-green-600">Categorized as: Entertainment</p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-medium mb-2">How It Works</h3>
                    <div className="rounded-lg border p-4 bg-muted/50 space-y-3">
                      <p className="text-sm">
                        When a transaction is imported from your bank, the system analyzes the description and matches
                        it against predefined patterns.
                      </p>
                      <p className="text-sm">
                        For example, if your transaction contains words like "restaurant" or "food", it will be
                        categorized as "Food & Dining".
                      </p>
                      <p className="text-sm">
                        You can customize these rules to better match your spending habits and make your financial
                        tracking more accurate.
                      </p>
                      <div className="flex items-center gap-2 text-primary text-sm">
                        <PiggyBank className="h-4 w-4" />
                        <span>Accurate categorization helps you track your budget more effectively!</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
