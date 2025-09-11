"use client"

import { useEffect, useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import Dashboard from "@/components/dashboard"
import TransactionsHub from "@/components/transactions/transactions-hub"
import TripPlanner from "@/components/trips/trip-planner"
import BudgetSettings from "@/components/budget-settings"
import FinancialGoals from "@/components/financial-goals"
import ReportsGenerator from "@/components/reports-generator"
import { Button } from "@/components/ui/button"
import { ThemeProvider } from "@/components/theme-provider"
import { Moon, Sun } from "lucide-react"
import { DownloadIcon, UploadIcon } from "lucide-react"
import { initDB } from "@/lib/db"
import { useToast } from "@/hooks/use-toast"
import { getCurrencySymbol, getUserCurrency } from "@/lib/currency-utils"
import { AuthForm } from "@/components/auth/auth-form"

const loadStoredUser = (): { user: any | null; migrated: boolean } => {
  const raw = typeof window !== "undefined" ? localStorage.getItem("finance_tracker_user") : null
  if (!raw || raw === "undefined" || raw === "null") {
    return { user: null, migrated: false }
  }
  try {
    const parsed = JSON.parse(raw)
    return { user: parsed, migrated: false }
  } catch {
    // Legacy value: plain username string from older builds
    const fallbackUser = {
      id: `legacy-${Date.now()}`,
      name: raw, // the previous value was the username
      email: "",
      profileImage: null,
      createdAt: new Date().toISOString(),
    }
    localStorage.setItem("finance_tracker_user", JSON.stringify(fallbackUser))
    return { user: fallbackUser, migrated: true }
  }
}

export default function HomePage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [deviceType, setDeviceType] = useState("desktop")
  const [currencySymbol, setCurrencySymbol] = useState("₹")
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null)
  const { toast } = useToast()
  const [theme, setTheme] = useState<"system" | "light" | "dark">("system")

  useEffect(() => {
    // Initialize the database
    initDB().then(() => {
      setIsLoading(false)
      // Check if user is already logged in (with migration for legacy string values)
      const { user: loadedUser } = loadStoredUser()
      if (loadedUser) {
        setUser(loadedUser)
        setIsLoggedIn(true)
      }

      // Get currency symbol
      const currency = getUserCurrency()
      setCurrencySymbol(getCurrencySymbol(currency))
    })

    // Detect device type for responsive design
    const detectDeviceType = () => {
      const width = window.innerWidth
      if (width < 640) {
        setDeviceType("mobile")
      } else if (width < 1024) {
        setDeviceType("tablet")
      } else {
        setDeviceType("desktop")
      }
    }

    detectDeviceType()
    window.addEventListener("resize", detectDeviceType)

    const savedTheme = localStorage.getItem("ft_theme")
    if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "system") {
      setTheme(savedTheme)
      if (savedTheme === "dark") document.documentElement.classList.add("dark")
      else document.documentElement.classList.remove("dark")
    }

    return () => {
      window.removeEventListener("resize", detectDeviceType)
    }
  }, [])

  const handleLogin = (userData: any) => {
    setUser(userData)
    setIsLoggedIn(true)
  }

  const handleLogout = () => {
    localStorage.removeItem("finance_tracker_user")
    setIsLoggedIn(false)
    setUser(null)
    toast({
      title: "Logged out successfully",
      description: "You have been logged out",
    })
  }

  const handleAccountChange = (accountId: number) => {
    setSelectedAccountId(accountId)
  }

  const handleProfileUpdate = () => {
    // Refresh user data from localStorage
    const storedUser = localStorage.getItem("finance_tracker_user")
    if (storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser)
        setUser(parsedUser)
      } catch (error) {
        console.error("Error parsing stored user:", error)
      }
    }
  }

  const handleReceiptData = (receiptData: any) => {
    // Navigate to add transaction tab with pre-filled data
    // For now, just show a toast
    toast({
      title: "Receipt Scanned",
      description: `${receiptData.description}: ₹${receiptData.amount}`,
    })
  }

  const exportData = async () => {
    try {
      // Get all data from IndexedDB
      const db = await initDB()
      const transactions = await db.getAll("transactions")
      const budgets = await db.getAll("budgets")
      const goals = await db.getAll("goals")
      const accounts = await db.getAll("accounts")
      const recurringTransactions = await db.getAll("recurring_transactions")

      // Create a JSON file
      const data = {
        transactions,
        budgets,
        goals,
        accounts,
        recurringTransactions,
        exportDate: new Date().toISOString(),
      }

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
      const url = URL.createObjectURL(blob)

      // Create a download link and trigger it
      const a = document.createElement("a")
      a.href = url
      a.download = `finance_tracker_backup_${new Date().toISOString().split("T")[0]}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      toast({
        title: "Backup successful",
        description: "Your data has been exported successfully",
      })
    } catch (error) {
      toast({
        title: "Backup failed",
        description: "There was an error exporting your data",
        variant: "destructive",
      })
    }
  }

  const importData = async () => {
    try {
      // Create a file input element
      const input = document.createElement("input")
      input.type = "file"
      input.accept = ".json"

      input.onchange = async (e) => {
        const file = e.target.files?.[0]
        if (!file) return

        const reader = new FileReader()
        reader.onload = async (event) => {
          try {
            const data = JSON.parse(event.target?.result as string)

            // Validate the data structure
            if (!data.transactions || !Array.isArray(data.transactions)) {
              throw new Error("Invalid backup file: missing transactions")
            }

            // Import the data into IndexedDB
            const db = await initDB()

            // Clear existing data
            await db.clear("transactions")
            await db.clear("budgets")

            // Add new data
            for (const transaction of data.transactions) {
              await db.add("transactions", transaction)
            }

            if (data.budgets && Array.isArray(data.budgets)) {
              for (const budget of data.budgets) {
                await db.add("budgets", budget)
              }
            }

            if (data.goals && Array.isArray(data.goals)) {
              for (const goal of data.goals) {
                await db.add("goals", goal)
              }
            }

            if (data.accounts && Array.isArray(data.accounts)) {
              for (const account of data.accounts) {
                await db.add("accounts", account)
              }
            }

            if (data.recurringTransactions && Array.isArray(data.recurringTransactions)) {
              for (const rt of data.recurringTransactions) {
                await db.add("recurring_transactions", rt)
              }
            }

            toast({
              title: "Import successful",
              description: "Your data has been imported successfully",
            })

            // Refresh the page to show the imported data
            window.location.reload()
          } catch (error) {
            toast({
              title: "Import failed",
              description: (error as Error).message || "There was an error importing your data",
              variant: "destructive",
            })
          }
        }
        reader.readAsText(file)
      }

      input.click()
    } catch (error) {
      toast({
        title: "Import failed",
        description: "There was an error importing your data",
        variant: "destructive",
      })
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
    }).format(amount)
  }

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark"
    setTheme(next)
    localStorage.setItem("ft_theme", next)
    if (next === "dark") document.documentElement.classList.add("dark")
    else document.documentElement.classList.remove("dark")
  }

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    )
  }

  if (!isLoggedIn) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-muted/40 p-4">
        <AuthForm onSuccess={handleLogin} />
      </div>
    )
  }

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <main className="container mx-auto max-w-7xl px-3 py-6 md:px-6">
        <a href="#content" className="sr-only focus:not-sr-only">
          Skip to content
        </a>
        <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold">Personal Finance Tracker</h1>
            <p className="text-sm text-muted-foreground">
              Accessible and responsive across mobile, tablet, and desktop
            </p>
          </div>
          <Button onClick={toggleTheme} variant="outline" aria-label="Toggle theme">
            {theme === "dark" ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />} Toggle Theme
          </Button>
        </div>

        <div id="content">
          <Tabs defaultValue="dashboard" className="w-full">
            <TabsList className="mb-4 flex flex-wrap">
              <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
              <TabsTrigger value="transactions">Transactions</TabsTrigger>
              <TabsTrigger value="trips">Trips</TabsTrigger>
              <TabsTrigger value="budgets">Budgets</TabsTrigger>
              <TabsTrigger value="goals">Goals</TabsTrigger>
              <TabsTrigger value="reports">Reports</TabsTrigger>
            </TabsList>

            <TabsContent value="dashboard" className="space-y-4">
              <Dashboard />
            </TabsContent>

            <TabsContent value="transactions" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Transactions</CardTitle>
                  <CardDescription>
                    Join and add transactions in one place. Scan to pay via UPI, add required descriptions or voice
                    notes, see recent top five, and filter all by dates.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <TransactionsHub />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="trips" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Trips for Student Groups</CardTitle>
                  <CardDescription>
                    Create a group chat, add shared expenses, rename/delete groups, see history, and settle up with
                    minimal transactions.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <TripPlanner />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="budgets" className="space-y-4">
              <BudgetSettings />
            </TabsContent>

            <TabsContent value="goals" className="space-y-4">
              <FinancialGoals />
            </TabsContent>

            <TabsContent value="reports" className="space-y-4">
              <ReportsGenerator />
            </TabsContent>
          </Tabs>
        </div>

        <div className="mt-4 flex md:hidden">
          <div className="grid w-full grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={exportData}
              className="transition-all hover:bg-primary hover:text-primary-foreground bg-transparent"
            >
              <DownloadIcon className="mr-2 h-4 w-4" />
              Export
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={importData}
              className="transition-all hover:bg-primary hover:text-primary-foreground bg-transparent"
            >
              <UploadIcon className="mr-2 h-4 w-4" />
              Import
            </Button>
          </div>
        </div>

        <footer className="mt-8 text-center text-sm text-muted-foreground">
          <p>Optimized for {deviceType} devices and all modern browsers</p>
        </footer>
      </main>
    </ThemeProvider>
  )
}
