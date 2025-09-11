"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Download, FileSpreadsheet, FileText, Upload, FilePlus2, AlertCircle, Check } from "lucide-react"
import { initDB } from "@/lib/db"
import { useToast } from "@/hooks/use-toast"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Progress } from "@/components/ui/progress"
import * as XLSX from "xlsx"
import { jsPDF } from "jspdf"
import "jspdf-autotable"

export function FileImportExport() {
  const [isExporting, setIsExporting] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [importStatus, setImportStatus] = useState<"idle" | "success" | "error">("idle")
  const { toast } = useToast()

  // Export data to Excel
  const exportToExcel = async () => {
    try {
      setIsExporting(true)
      setProgress(10)

      // Get data from IndexedDB
      const db = await initDB()
      setProgress(30)

      const transactions = await db.getAll("transactions")
      setProgress(50)

      const budgets = await db.getAll("budgets")
      setProgress(70)

      // Format transactions for Excel
      const transactionData = transactions.map((t) => ({
        ID: t.id,
        Type: t.type,
        Amount: t.amount,
        Category: t.category,
        Description: t.description,
        Date: t.date,
      }))

      // Create workbook with multiple sheets
      const wb = XLSX.utils.book_new()

      // Add transactions sheet
      const transactionWS = XLSX.utils.json_to_sheet(transactionData)
      XLSX.utils.book_append_sheet(wb, transactionWS, "Transactions")

      // Add budgets sheet
      const budgetData = budgets.map((b) => ({
        ID: b.id,
        Category: b.category,
        Limit: b.limit,
        Period: b.period,
      }))
      const budgetWS = XLSX.utils.json_to_sheet(budgetData)
      XLSX.utils.book_append_sheet(wb, budgetWS, "Budgets")

      setProgress(90)

      // Export to Excel file
      XLSX.writeFile(wb, `finance_tracker_export_${new Date().toISOString().split("T")[0]}.xlsx`)

      setProgress(100)
      toast({
        title: "Export successful",
        description: "Your data has been exported to Excel",
      })
    } catch (error) {
      toast({
        title: "Export failed",
        description: "There was an error exporting your data to Excel",
        variant: "destructive",
      })
    } finally {
      setTimeout(() => {
        setIsExporting(false)
        setProgress(0)
      }, 1000)
    }
  }

  // Export data to CSV
  const exportToCSV = async () => {
    try {
      setIsExporting(true)
      setProgress(10)

      // Get data from IndexedDB
      const db = await initDB()
      setProgress(40)

      const transactions = await db.getAll("transactions")
      setProgress(70)

      // Format transactions for CSV
      const transactionData = transactions.map((t) => ({
        ID: t.id,
        Type: t.type,
        Amount: t.amount,
        Category: t.category,
        Description: t.description,
        Date: t.date,
      }))

      // Convert to CSV
      const ws = XLSX.utils.json_to_sheet(transactionData)
      const csv = XLSX.utils.sheet_to_csv(ws)

      // Create download link
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.setAttribute("download", `finance_tracker_export_${new Date().toISOString().split("T")[0]}.csv`)
      document.body.appendChild(link)

      setProgress(90)
      link.click()
      document.body.removeChild(link)

      setProgress(100)
      toast({
        title: "Export successful",
        description: "Your data has been exported to CSV",
      })
    } catch (error) {
      toast({
        title: "Export failed",
        description: "There was an error exporting your data to CSV",
        variant: "destructive",
      })
    } finally {
      setTimeout(() => {
        setIsExporting(false)
        setProgress(0)
      }, 1000)
    }
  }

  // Export data to PDF
  const exportToPDF = async () => {
    try {
      setIsExporting(true)
      setProgress(10)

      // Get data from IndexedDB
      const db = await initDB()
      setProgress(30)

      const transactions = await db.getAll("transactions")
      setProgress(50)

      const budgets = await db.getAll("budgets")
      setProgress(60)

      // Create PDF document
      const doc = new jsPDF()

      // Add title
      doc.setFontSize(18)
      doc.text("Finance Tracker Report", 14, 22)
      doc.setFontSize(11)
      doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 14, 30)

      // Add transactions table
      doc.setFontSize(14)
      doc.text("Transactions", 14, 45)

      // Format transaction data for table
      const transactionData = transactions.map((t) => [
        t.id.toString(),
        t.type,
        `₹${t.amount.toFixed(2)}`,
        t.category,
        t.description.substring(0, 20) + (t.description.length > 20 ? "..." : ""),
        new Date(t.date).toLocaleDateString(),
      ])

      // Add transaction table
      setProgress(70)
      doc.autoTable({
        startY: 50,
        head: [["ID", "Type", "Amount", "Category", "Description", "Date"]],
        body: transactionData,
        theme: "striped",
        headStyles: { fillColor: [41, 128, 185] },
      })

      // Add budgets table
      const finalY = (doc as any).lastAutoTable.finalY + 15
      doc.setFontSize(14)
      doc.text("Budgets", 14, finalY)

      // Format budget data for table
      const budgetData = budgets.map((b) => [b.id.toString(), b.category, `₹${b.limit.toFixed(2)}`, b.period])

      // Add budget table
      setProgress(90)
      doc.autoTable({
        startY: finalY + 5,
        head: [["ID", "Category", "Limit", "Period"]],
        body: budgetData,
        theme: "striped",
        headStyles: { fillColor: [41, 128, 185] },
      })

      // Save PDF
      doc.save(`finance_tracker_report_${new Date().toISOString().split("T")[0]}.pdf`)

      setProgress(100)
      toast({
        title: "Export successful",
        description: "Your data has been exported to PDF",
      })
    } catch (error) {
      toast({
        title: "Export failed",
        description: "There was an error exporting your data to PDF",
        variant: "destructive",
      })
    } finally {
      setTimeout(() => {
        setIsExporting(false)
        setProgress(0)
      }, 1000)
    }
  }

  // Import data from Excel or CSV
  const importFromFile = () => {
    try {
      setImportStatus("idle")

      // Create file input
      const input = document.createElement("input")
      input.type = "file"
      input.accept = ".xlsx,.xls,.csv"

      input.onchange = async (e) => {
        const file = e.target.files[0]
        if (!file) return

        try {
          setIsImporting(true)
          setProgress(10)

          // Read file
          const reader = new FileReader()

          reader.onload = async (event) => {
            try {
              setProgress(30)

              // Parse file
              const data = new Uint8Array(event.target.result as ArrayBuffer)
              const workbook = XLSX.read(data, { type: "array" })

              setProgress(50)

              // Check if workbook has transactions sheet
              if (!workbook.SheetNames.includes("Transactions")) {
                throw new Error("Invalid file format: Missing Transactions sheet")
              }

              // Get transactions
              const transactionsSheet = workbook.Sheets["Transactions"]
              const transactions = XLSX.utils.sheet_to_json(transactionsSheet)

              setProgress(70)

              // Validate transactions
              if (!transactions.length) {
                throw new Error("No transactions found in file")
              }

              // Import into IndexedDB
              const db = await initDB()

              // Clear existing data
              await db.clear("transactions")

              // Add new transactions
              for (const t of transactions) {
                await db.add("transactions", {
                  type: t.Type || t.type,
                  amount: Number(t.Amount || t.amount),
                  category: t.Category || t.category,
                  description: t.Description || t.description,
                  date: t.Date || t.date,
                })
              }

              // Import budgets if available
              if (workbook.SheetNames.includes("Budgets")) {
                const budgetsSheet = workbook.Sheets["Budgets"]
                const budgets = XLSX.utils.sheet_to_json(budgetsSheet)

                if (budgets.length) {
                  await db.clear("budgets")

                  for (const b of budgets) {
                    await db.add("budgets", {
                      category: b.Category || b.category,
                      limit: Number(b.Limit || b.limit),
                      period: b.Period || b.period,
                    })
                  }
                }
              }

              setProgress(100)
              setImportStatus("success")

              toast({
                title: "Import successful",
                description: `Imported ${transactions.length} transactions`,
              })

              // Reload page after 2 seconds
              setTimeout(() => {
                window.location.reload()
              }, 2000)
            } catch (error) {
              setImportStatus("error")
              toast({
                title: "Import failed",
                description: error.message || "There was an error importing your data",
                variant: "destructive",
              })
            }
          }

          reader.readAsArrayBuffer(file)
        } catch (error) {
          setImportStatus("error")
          toast({
            title: "Import failed",
            description: "There was an error reading your file",
            variant: "destructive",
          })
        }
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>Import & Export Data</CardTitle>
        <CardDescription>Import from Excel/CSV or export your financial data</CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="export">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="export">Export Data</TabsTrigger>
            <TabsTrigger value="import">Import Data</TabsTrigger>
          </TabsList>

          <TabsContent value="export" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <Button onClick={exportToExcel} disabled={isExporting} className="flex items-center justify-center gap-2">
                <FileSpreadsheet className="h-4 w-4" />
                Export to Excel
              </Button>

              <Button onClick={exportToCSV} disabled={isExporting} className="flex items-center justify-center gap-2">
                <FileText className="h-4 w-4" />
                Export to CSV
              </Button>

              <Button onClick={exportToPDF} disabled={isExporting} className="flex items-center justify-center gap-2">
                <Download className="h-4 w-4" />
                Export to PDF
              </Button>
            </div>

            {isExporting && (
              <div className="space-y-2">
                <Progress value={progress} className="h-2" />
                <p className="text-sm text-muted-foreground text-center">
                  {progress < 100 ? "Exporting data..." : "Export complete!"}
                </p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="import" className="space-y-4">
            <div className="flex flex-col items-center justify-center gap-4 p-4 border-2 border-dashed rounded-lg">
              <div className="flex flex-col items-center text-center">
                <FilePlus2 className="h-10 w-10 text-muted-foreground mb-2" />
                <h3 className="text-lg font-medium">Import from Excel or CSV</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Upload an Excel or CSV file to import your transactions
                </p>
              </div>

              <Button onClick={importFromFile} disabled={isImporting} className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                Select File to Import
              </Button>
            </div>

            {isImporting && (
              <div className="space-y-2">
                <Progress value={progress} className="h-2" />
                <p className="text-sm text-muted-foreground text-center">
                  {progress < 100 ? "Importing data..." : "Import complete!"}
                </p>
              </div>
            )}

            {importStatus === "success" && (
              <Alert variant="default" className="bg-green-50 text-green-800 dark:bg-green-900 dark:text-green-50">
                <Check className="h-4 w-4" />
                <AlertTitle>Import Successful</AlertTitle>
                <AlertDescription>
                  Your data has been imported successfully. The page will reload shortly.
                </AlertDescription>
              </Alert>
            )}

            {importStatus === "error" && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Import Failed</AlertTitle>
                <AlertDescription>
                  There was an error importing your data. Please check your file format and try again.
                </AlertDescription>
              </Alert>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
