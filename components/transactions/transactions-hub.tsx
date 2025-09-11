"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { useToast } from "@/hooks/use-toast"
import { initDB } from "@/lib/db"
import TransactionHistory from "@/components/transaction-history"
import PaymentModal from "@/components/payment-gateway/payment-modal"
import { IndianRupee, QrCode, Mic, FileAudio, Send, Link2, Split, Plus, CreditCard, Zap } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import VoiceRecorder from "@/components/voice-recorder"
import { cn } from "@/lib/utils"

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

type PaymentApp = "gpay" | "paytm" | "phonepe" | "any"

type TransactionRecord = {
  id?: number
  type: "income" | "expense"
  amount: number
  category: string
  description: string
  date: string
  paymentMethod?: PaymentApp | string
  upiPa?: string
  upiPn?: string
  audioNoteBase64?: string | null
  transactionId?: string
  merchantName?: string
  status?: string
}

function buildUpiUri({ pa, pn, am, tn }: { pa: string; pn: string; am: number; tn: string }) {
  return `upi://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${encodeURIComponent(
    am.toFixed(2),
  )}&cu=INR&tn=${encodeURIComponent(tn)}`
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

export default function TransactionsHub() {
  const { toast } = useToast()
  const [refreshKey, setRefreshKey] = useState(0)
  const [recentTransactions, setRecentTransactions] = useState<TransactionRecord[]>([])
  const [isLoadingRecent, setIsLoadingRecent] = useState(true)

  // Payment Gateway Modal
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
  const [paymentPrefilledData, setPaymentPrefilledData] = useState<any>(null)

  // Pay & Add state
  const [amount, setAmount] = useState<string>("")
  const [category, setCategory] = useState<string>("food")
  const [paymentApp, setPaymentApp] = useState<PaymentApp>("any")
  const [upiPa, setUpiPa] = useState<string>("merchant@upi")
  const [upiPn, setUpiPn] = useState<string>("Merchant Name")
  const [textDescription, setTextDescription] = useState<string>("")
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const upiLinkRef = useRef<string>("")

  // Join Transaction state
  const [joinToken, setJoinToken] = useState<string>("")

  // Smart Split helper
  const [smartRows, setSmartRows] = useState<{ name: string; paid: string }[]>([
    { name: "You", paid: "" },
    { name: "Friend 1", paid: "" },
  ])

  const upiUri = useMemo(() => {
    const am = Number(amount || "0")
    const tn = textDescription?.trim() || "Payment"
    if (!am || !upiPa || !upiPn) return ""
    return buildUpiUri({ pa: upiPa, pn: upiPn, am, tn })
  }, [amount, upiPa, upiPn, textDescription])

  useEffect(() => {
    loadRecent()
  }, [])

  async function loadRecent() {
    try {
      setIsLoadingRecent(true)
      const db = await initDB()
      const all = await db.getAll("transactions")
      const sorted = [...all].sort((a: any, b: any) => {
        const ad = a.date ? new Date(a.date).getTime() : 0
        const bd = b.date ? new Date(b.date).getTime() : 0
        if (bd !== ad) return bd - ad
        return (b.id || 0) - (a.id || 0)
      })
      setRecentTransactions(sorted.slice(0, 5))
    } catch {
      toast({
        title: "Error loading recent transactions",
        description: "Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsLoadingRecent(false)
    }
  }

  const openUpiLink = useCallback(() => {
    if (!upiUri) {
      toast({
        title: "Missing payment details",
        description: "Enter amount and UPI details to generate payment link.",
        variant: "destructive",
      })
      return
    }
    upiLinkRef.current = upiUri
    try {
      window.location.href = upiUri
    } catch {}
  }, [upiUri, toast])

  const handleMarkPaidAndAdd = useCallback(async () => {
    if (!amount || Number(amount) <= 0) {
      toast({ title: "Enter a valid amount", variant: "destructive" })
      return
    }
    if (!category) {
      toast({ title: "Select a category", variant: "destructive" })
      return
    }
    if (!textDescription.trim() && !audioBlob) {
      toast({
        title: "Description required",
        description: "Add a text description or record a voice note.",
        variant: "destructive",
      })
      return
    }

    try {
      setIsGenerating(true)
      const db = await initDB()

      let audioNoteBase64: string | null = null
      if (audioBlob) {
        audioNoteBase64 = await blobToBase64(audioBlob)
      }

      const newTx: TransactionRecord = {
        type: "expense",
        amount: Number(amount),
        category,
        description: textDescription.trim() || "Voice note attached",
        date: new Date().toISOString().split("T")[0],
        paymentMethod: paymentApp,
        upiPa,
        upiPn,
        audioNoteBase64,
        status: "completed",
      }

      await db.add("transactions", newTx)

      toast({
        title: "Payment recorded",
        description: "Transaction added to recent and history.",
      })

      setTextDescription("")
      setAudioBlob(null)
      setAmount("")
      await loadRecent()
      setRefreshKey((k) => k + 1)
    } catch {
      toast({
        title: "Failed to save transaction",
        description: "Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsGenerating(false)
    }
  }, [amount, category, textDescription, audioBlob, paymentApp, upiPa, upiPn, toast])

  const handleApplyJoinToken = useCallback(async () => {
    if (!joinToken.trim()) {
      toast({ title: "Enter a join token", variant: "destructive" })
      return
    }
    try {
      const decoded = atob(joinToken.trim())
      const data = JSON.parse(decoded)
      if (!data || typeof data !== "object") throw new Error("Invalid token")

      if (data.amount) setAmount(String(data.amount))
      if (data.category) setCategory(String(data.category))
      if (data.description) setTextDescription(String(data.description))

      toast({
        title: "Prefilled from join token",
        description: "Review details and complete payment.",
      })
    } catch {
      toast({
        title: "Invalid join token",
        description: "Double-check and try again.",
        variant: "destructive",
      })
    }
  }, [joinToken, toast])

  const handleCopyLink = useCallback(() => {
    if (!upiUri) return
    navigator.clipboard.writeText(upiUri).then(() => {
      toast({ title: "Payment link copied" })
    })
  }, [upiUri, toast])

  const handleSecurePayment = useCallback(() => {
    if (!amount || Number(amount) <= 0) {
      toast({ title: "Enter a valid amount", variant: "destructive" })
      return
    }
    if (!category) {
      toast({ title: "Select a category", variant: "destructive" })
      return
    }
    if (!textDescription.trim()) {
      toast({ title: "Enter a description", variant: "destructive" })
      return
    }

    setPaymentPrefilledData({
      amount: Number(amount),
      description: textDescription,
      category,
      merchantName: upiPn,
    })
    setIsPaymentModalOpen(true)
  }, [amount, category, textDescription, upiPn])

  const handlePaymentComplete = useCallback(
    async (transactionId: string, paymentData: any) => {
      toast({
        title: "Payment Successful",
        description: `Transaction ${transactionId} completed successfully`,
      })

      // Clear form
      setAmount("")
      setTextDescription("")
      setCategory("food")

      // Refresh recent transactions
      await loadRecent()
      setRefreshKey((k) => k + 1)

      // Close modal after a delay to show success state
      setTimeout(() => {
        setIsPaymentModalOpen(false)
        setPaymentPrefilledData(null)
      }, 2000)
    },
    [toast],
  )

  // Smart Split calculations
  const smartEqualShare = useMemo(() => {
    const paid = smartRows.map((r) => Number(r.paid || "0"))
    const total = paid.reduce((a, b) => a + b, 0)
    const n = smartRows.length || 1
    const share = total / n
    const balance = paid.map((amt) => Math.round((amt - share) * 100) / 100) // +ve: receive
    const debtors: { idx: number; amount: number }[] = []
    const creditors: { idx: number; amount: number }[] = []
    balance.forEach((b, i) => {
      if (b < -0.01) debtors.push({ idx: i, amount: -b })
      else if (b > 0.01) creditors.push({ idx: i, amount: b })
    })
    const transfers: { from: number; to: number; amount: number }[] = []
    let i = 0,
      j = 0
    while (i < debtors.length && j < creditors.length) {
      const pay = Math.min(debtors[i].amount, creditors[j].amount)
      transfers.push({ from: debtors[i].idx, to: creditors[j].idx, amount: Math.round(pay * 100) / 100 })
      debtors[i].amount -= pay
      creditors[j].amount -= pay
      if (debtors[i].amount < 0.01) i++
      if (creditors[j].amount < 0.01) j++
    }
    return { total, share, balance, transfers }
  }, [smartRows])

  function addSmartRow() {
    setSmartRows((rows) => [...rows, { name: `Friend ${rows.length}`, paid: "" }])
  }

  function updateSmartRow(i: number, key: "name" | "paid", val: string) {
    setSmartRows((rows) => rows.map((r, idx) => (idx === i ? { ...r, [key]: val } : r)))
  }

  function removeSmartRow(i: number) {
    setSmartRows((rows) => rows.filter((_, idx) => idx !== i))
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Pay & Add */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-yellow-500" />
              Quick Pay & Add
            </CardTitle>
            <CardDescription>Fast UPI payments or secure gateway checkout</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="amount">Amount (₹)</Label>
                <div className="relative">
                  <IndianRupee className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="amount"
                    inputMode="decimal"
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

              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger id="category" aria-label="Select category">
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
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="payment-app">Payment App</Label>
                <Select value={paymentApp} onValueChange={(v) => setPaymentApp(v as PaymentApp)}>
                  <SelectTrigger id="payment-app" aria-label="Select payment app">
                    <SelectValue placeholder="Choose app" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any UPI App</SelectItem>
                    <SelectItem value="gpay">Google Pay</SelectItem>
                    <SelectItem value="phonepe">PhonePe</SelectItem>
                    <SelectItem value="paytm">Paytm</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="upi-pa">UPI ID (pa)</Label>
                <Input
                  id="upi-pa"
                  placeholder="merchant@upi"
                  value={upiPa}
                  onChange={(e) => setUpiPa(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="upi-pn">Recipient Name (pn)</Label>
                <Input
                  id="upi-pn"
                  placeholder="Merchant Name"
                  value={upiPn}
                  onChange={(e) => setUpiPn(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Quick UPI</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={openUpiLink} disabled={!upiUri}>
                    <Send className="mr-2 h-4 w-4" />
                    Pay now
                  </Button>
                  <Button type="button" variant="outline" size="icon" onClick={handleCopyLink} disabled={!upiUri}>
                    <Link2 className="h-4 w-4" />
                    <span className="sr-only">Copy payment link</span>
                  </Button>
                </div>
              </div>
            </div>

            {upiUri ? (
              <div className="flex items-center justify-center rounded-md border p-3">
                <div className="flex flex-col items-center gap-2">
                  <QRCodeSVG value={upiUri} size={148} includeMargin />
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <QrCode className="h-3 w-3" aria-hidden="true" />
                    <span className="sr-only">QR code for UPI payment</span>
                    Scan with Google Pay / PhonePe / Paytm
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">Enter amount and UPI details to generate QR</div>
            )}

            <Separator />

            <div className="space-y-2">
              <Label htmlFor="description">Description (required)</Label>
              <Textarea
                id="description"
                placeholder="What is this payment for?"
                value={textDescription}
                onChange={(e) => setTextDescription(e.target.value)}
              />
              <div className="flex items-center justify-between">
                <div className="text-xs text-muted-foreground">Or record a voice note</div>
                <Mic className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </div>
              <VoiceRecorder onRecorded={(blob) => setAudioBlob(blob)} onClear={() => setAudioBlob(null)} />
              {audioBlob && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <FileAudio className="h-4 w-4" aria-hidden="true" />
                  Voice note attached
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button className="w-full" disabled={isGenerating} onClick={handleMarkPaidAndAdd}>
                {isGenerating ? "Saving..." : "Mark as Paid & Add"}
              </Button>
              <Button variant="outline" className="w-full bg-transparent" onClick={handleSecurePayment}>
                <CreditCard className="mr-2 h-4 w-4" />
                Secure Gateway
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Join + Recent + All + Smart Split */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Join Transaction</CardTitle>
              <CardDescription>Paste a join token to prefill and add your part</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-3 md:flex-row">
                <Input
                  placeholder="Paste join token"
                  aria-label="Join token"
                  value={joinToken}
                  onChange={(e) => setJoinToken(e.target.value)}
                />
                <Button variant="outline" onClick={handleApplyJoinToken} aria-label="Apply join token">
                  Apply
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                A join token is a shared string that encodes amount/category/description.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent</CardTitle>
              <CardDescription>Top five transactions</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingRecent ? (
                <div className="flex items-center justify-center py-8">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
              ) : recentTransactions.length === 0 ? (
                <div className="text-sm text-muted-foreground">No recent transactions.</div>
              ) : (
                <div className="rounded-md border overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="px-3 py-2 text-left">Date</th>
                        <th className="px-3 py-2 text-left">Description</th>
                        <th className="px-3 py-2 text-left">Category</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentTransactions.map((t) => (
                        <tr key={t.id}>
                          <td className="px-3 py-2">{new Date(t.date).toLocaleDateString()}</td>
                          <td className="px-3 py-2">{t.description}</td>
                          <td className="px-3 py-2 capitalize">{t.category}</td>
                          <td
                            className={cn(
                              "px-3 py-2 text-right",
                              t.type === "income" ? "text-green-600" : "text-red-600",
                            )}
                          >
                            ₹{t.amount.toFixed(2)}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {t.status === "completed" && (
                              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-green-100 text-green-800">
                                Completed
                              </span>
                            )}
                            {!t.status && (
                              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-gray-100 text-gray-800">
                                Manual
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Split className="h-5 w-5" aria-hidden="true" /> Smart Split (helper)
              </CardTitle>
              <CardDescription>Like Splitwise: simplify who owes whom</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-md border p-3 space-y-2">
                {smartRows.map((r, i) => (
                  <div key={i} className="grid grid-cols-1 gap-2 md:grid-cols-3">
                    <Input
                      placeholder="Name"
                      value={r.name}
                      onChange={(e) => updateSmartRow(i, "name", e.target.value)}
                    />
                    <Input
                      placeholder="Paid amount"
                      type="number"
                      inputMode="decimal"
                      value={r.paid}
                      onChange={(e) => updateSmartRow(i, "paid", e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => removeSmartRow(i)} aria-label="Remove person">
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
                <Button variant="ghost" size="sm" onClick={addSmartRow} className="mt-1">
                  <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                  Add person
                </Button>
              </div>
              <div className="text-sm text-muted-foreground" aria-live="polite">
                Total: ₹{smartEqualShare.total.toFixed(2)} • Per-person share: ₹{smartEqualShare.share.toFixed(2)}
              </div>
              <div className="rounded-md border overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/30">
                    <tr>
                      <th className="px-3 py-2 text-left">From</th>
                      <th className="px-3 py-2 text-left">To</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {smartEqualShare.transfers.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-3 py-2 text-center text-muted-foreground">
                          Everyone is settled up.
                        </td>
                      </tr>
                    ) : (
                      smartEqualShare.transfers.map((t, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2">{smartRows[t.from]?.name || `#${t.from + 1}`}</td>
                          <td className="px-3 py-2">{smartRows[t.to]?.name || `#${t.to + 1}`}</td>
                          <td className="px-3 py-2 text-right">₹{t.amount.toFixed(2)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>View All</CardTitle>
              <CardDescription>Filter by dates, type, and category</CardDescription>
            </CardHeader>
            <CardContent>
              <TransactionHistory refreshKey={refreshKey} />
            </CardContent>
          </Card>
        </div>
      </div>

      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false)
          setPaymentPrefilledData(null)
        }}
        onPaymentComplete={handlePaymentComplete}
        prefilledData={paymentPrefilledData}
      />
    </>
  )
}
