"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { useToast } from "@/hooks/use-toast"
import { initDB } from "@/lib/db"
import {
  CreditCard,
  Smartphone,
  Building2,
  Wallet,
  Shield,
  CheckCircle,
  IndianRupee,
  ArrowLeft,
  Copy,
  Download,
} from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { cn } from "@/lib/utils"

type PaymentMethod = "upi" | "card" | "netbanking" | "wallet"
type PaymentStatus = "idle" | "processing" | "success" | "failed"

interface PaymentData {
  amount: number
  description: string
  category: string
  paymentMethod: PaymentMethod
  merchantName?: string
  upiId?: string
  cardNumber?: string
  cardExpiry?: string
  cardCvv?: string
  cardName?: string
  bankName?: string
  walletProvider?: string
  walletNumber?: string
}

interface PaymentGatewayProps {
  onPaymentComplete?: (transactionId: string, paymentData: PaymentData) => void
  onCancel?: () => void
  prefilledData?: Partial<PaymentData>
}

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

const banks = [
  "State Bank of India",
  "HDFC Bank",
  "ICICI Bank",
  "Axis Bank",
  "Kotak Mahindra Bank",
  "Punjab National Bank",
  "Bank of Baroda",
  "Canara Bank",
  "Union Bank of India",
  "IDFC First Bank",
]

const walletProviders = [
  { value: "paytm", label: "Paytm" },
  { value: "phonepe", label: "PhonePe" },
  { value: "gpay", label: "Google Pay" },
  { value: "amazonpay", label: "Amazon Pay" },
  { value: "mobikwik", label: "MobiKwik" },
  { value: "freecharge", label: "FreeCharge" },
]

export default function PaymentGateway({ onPaymentComplete, onCancel, prefilledData }: PaymentGatewayProps) {
  const { toast } = useToast()
  const [step, setStep] = useState<"details" | "method" | "processing" | "success" | "receipt">("details")
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("idle")
  const [transactionId, setTransactionId] = useState<string>("")

  // Payment details
  const [amount, setAmount] = useState(prefilledData?.amount?.toString() || "")
  const [description, setDescription] = useState(prefilledData?.description || "")
  const [category, setCategory] = useState(prefilledData?.category || "food")
  const [merchantName, setMerchantName] = useState(prefilledData?.merchantName || "")

  // Payment method selection
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi")

  // UPI details
  const [upiId, setUpiId] = useState(prefilledData?.upiId || "")

  // Card details
  const [cardNumber, setCardNumber] = useState("")
  const [cardExpiry, setCardExpiry] = useState("")
  const [cardCvv, setCardCvv] = useState("")
  const [cardName, setCardName] = useState("")

  // Net banking
  const [bankName, setBankName] = useState("")

  // Wallet details
  const [walletProvider, setWalletProvider] = useState("")
  const [walletNumber, setWalletNumber] = useState("")

  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (prefilledData) {
      if (prefilledData.amount) setAmount(prefilledData.amount.toString())
      if (prefilledData.description) setDescription(prefilledData.description)
      if (prefilledData.category) setCategory(prefilledData.category)
      if (prefilledData.merchantName) setMerchantName(prefilledData.merchantName)
      if (prefilledData.paymentMethod) setPaymentMethod(prefilledData.paymentMethod)
      if (prefilledData.upiId) setUpiId(prefilledData.upiId)
    }
  }, [prefilledData])

  const validateDetails = () => {
    const newErrors: Record<string, string> = {}

    if (!amount || Number(amount) <= 0) {
      newErrors.amount = "Please enter a valid amount"
    }
    if (!description.trim()) {
      newErrors.description = "Please enter a description"
    }
    if (!category) {
      newErrors.category = "Please select a category"
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const validatePaymentMethod = () => {
    const newErrors: Record<string, string> = {}

    switch (paymentMethod) {
      case "upi":
        if (!upiId.trim()) {
          newErrors.upiId = "Please enter UPI ID"
        } else if (!upiId.includes("@")) {
          newErrors.upiId = "Please enter a valid UPI ID"
        }
        break
      case "card":
        if (!cardNumber.trim()) {
          newErrors.cardNumber = "Please enter card number"
        } else if (cardNumber.replace(/\s/g, "").length < 16) {
          newErrors.cardNumber = "Please enter a valid card number"
        }
        if (!cardExpiry.trim()) {
          newErrors.cardExpiry = "Please enter expiry date"
        }
        if (!cardCvv.trim()) {
          newErrors.cardCvv = "Please enter CVV"
        }
        if (!cardName.trim()) {
          newErrors.cardName = "Please enter cardholder name"
        }
        break
      case "netbanking":
        if (!bankName) {
          newErrors.bankName = "Please select your bank"
        }
        break
      case "wallet":
        if (!walletProvider) {
          newErrors.walletProvider = "Please select wallet provider"
        }
        if (!walletNumber.trim()) {
          newErrors.walletNumber = "Please enter wallet number/UPI ID"
        }
        break
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const formatCardNumber = (value: string) => {
    const v = value.replace(/\s+/g, "").replace(/[^0-9]/gi, "")
    const matches = v.match(/\d{4,16}/g)
    const match = (matches && matches[0]) || ""
    const parts = []
    for (let i = 0, len = match.length; i < len; i += 4) {
      parts.push(match.substring(i, i + 4))
    }
    if (parts.length) {
      return parts.join(" ")
    } else {
      return v
    }
  }

  const formatExpiry = (value: string) => {
    const v = value.replace(/\s+/g, "").replace(/[^0-9]/gi, "")
    if (v.length >= 2) {
      return v.substring(0, 2) + "/" + v.substring(2, 4)
    }
    return v
  }

  const generateUpiUri = () => {
    if (!upiId || !amount) return ""
    return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
      merchantName || "Merchant",
    )}&am=${encodeURIComponent(amount)}&cu=INR&tn=${encodeURIComponent(description)}`
  }

  const processPayment = async () => {
    setPaymentStatus("processing")
    setStep("processing")

    // Simulate payment processing
    await new Promise((resolve) => setTimeout(resolve, 3000))

    try {
      const db = await initDB()
      const txId = `TXN${Date.now()}${Math.random().toString(36).substr(2, 9).toUpperCase()}`

      const paymentData: PaymentData = {
        amount: Number(amount),
        description,
        category,
        paymentMethod,
        merchantName,
        upiId: paymentMethod === "upi" ? upiId : undefined,
        cardNumber: paymentMethod === "card" ? cardNumber.replace(/\s/g, "").replace(/\d(?=\d{4})/g, "*") : undefined,
        cardExpiry: paymentMethod === "card" ? cardExpiry : undefined,
        cardName: paymentMethod === "card" ? cardName : undefined,
        bankName: paymentMethod === "netbanking" ? bankName : undefined,
        walletProvider: paymentMethod === "wallet" ? walletProvider : undefined,
        walletNumber: paymentMethod === "wallet" ? walletNumber : undefined,
      }

      // Save transaction to database
      await db.add("transactions", {
        type: "expense",
        amount: Number(amount),
        category,
        description,
        date: new Date().toISOString().split("T")[0],
        paymentMethod,
        transactionId: txId,
        merchantName,
        status: "completed",
        createdAt: new Date().toISOString(),
      })

      setTransactionId(txId)
      setPaymentStatus("success")
      setStep("success")

      toast({
        title: "Payment Successful",
        description: `₹${amount} paid successfully`,
      })

      if (onPaymentComplete) {
        onPaymentComplete(txId, paymentData)
      }
    } catch (error) {
      setPaymentStatus("failed")
      toast({
        title: "Payment Failed",
        description: "There was an error processing your payment",
        variant: "destructive",
      })
    }
  }

  const copyTransactionId = () => {
    navigator.clipboard.writeText(transactionId)
    toast({
      title: "Copied",
      description: "Transaction ID copied to clipboard",
    })
  }

  const downloadReceipt = () => {
    const receiptData = {
      transactionId,
      amount: Number(amount),
      description,
      category,
      paymentMethod,
      merchantName,
      date: new Date().toISOString(),
      status: "completed",
    }

    const blob = new Blob([JSON.stringify(receiptData, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `receipt_${transactionId}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)

    toast({
      title: "Receipt Downloaded",
      description: "Payment receipt has been downloaded",
    })
  }

  const renderPaymentMethodIcon = (method: PaymentMethod) => {
    switch (method) {
      case "upi":
        return <Smartphone className="h-5 w-5" />
      case "card":
        return <CreditCard className="h-5 w-5" />
      case "netbanking":
        return <Building2 className="h-5 w-5" />
      case "wallet":
        return <Wallet className="h-5 w-5" />
    }
  }

  if (step === "processing") {
    return (
      <Card className="w-full max-w-md mx-auto">
        <CardContent className="flex flex-col items-center justify-center py-12">
          <div className="h-16 w-16 animate-spin rounded-full border-4 border-primary border-t-transparent mb-4"></div>
          <h3 className="text-lg font-semibold mb-2">Processing Payment</h3>
          <p className="text-sm text-muted-foreground text-center">
            Please wait while we process your payment securely...
          </p>
          <div className="flex items-center gap-2 mt-4 text-sm text-muted-foreground">
            <Shield className="h-4 w-4" />
            256-bit SSL Encrypted
          </div>
        </CardContent>
      </Card>
    )
  }

  if (step === "success") {
    return (
      <Card className="w-full max-w-md mx-auto">
        <CardContent className="flex flex-col items-center justify-center py-12">
          <CheckCircle className="h-16 w-16 text-green-500 mb-4" />
          <h3 className="text-lg font-semibold mb-2">Payment Successful!</h3>
          <p className="text-sm text-muted-foreground text-center mb-4">
            Your payment of ₹{amount} has been processed successfully.
          </p>

          <div className="w-full space-y-3 mb-6">
            <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
              <span className="text-sm font-medium">Transaction ID</span>
              <div className="flex items-center gap-2">
                <span className="text-sm font-mono">{transactionId}</span>
                <Button variant="ghost" size="icon" onClick={copyTransactionId}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
              <span className="text-sm font-medium">Amount</span>
              <span className="text-sm font-semibold">₹{amount}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
              <span className="text-sm font-medium">Description</span>
              <span className="text-sm">{description}</span>
            </div>
          </div>

          <div className="flex gap-3 w-full">
            <Button variant="outline" onClick={downloadReceipt} className="flex-1 bg-transparent">
              <Download className="mr-2 h-4 w-4" />
              Receipt
            </Button>
            <Button onClick={() => setStep("details")} className="flex-1">
              New Payment
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <div className="flex items-center gap-3">
          {step !== "details" && (
            <Button variant="ghost" size="icon" onClick={() => setStep(step === "method" ? "details" : "details")}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
          )}
          <div>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-green-500" />
              Secure Payment Gateway
            </CardTitle>
            <CardDescription>
              {step === "details" && "Enter payment details"}
              {step === "method" && "Choose payment method"}
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {step === "details" && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="amount">Amount (₹) *</Label>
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
                    className={cn("pl-9", errors.amount && "border-red-500")}
                  />
                </div>
                {errors.amount && <p className="text-sm text-red-500">{errors.amount}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="category">Category *</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger id="category" className={cn(errors.category && "border-red-500")}>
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
                {errors.category && <p className="text-sm text-red-500">{errors.category}</p>}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description *</Label>
              <Textarea
                id="description"
                placeholder="What is this payment for?"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={cn(errors.description && "border-red-500")}
              />
              {errors.description && <p className="text-sm text-red-500">{errors.description}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="merchant">Merchant Name (Optional)</Label>
              <Input
                id="merchant"
                placeholder="e.g., Amazon, Swiggy, etc."
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
              />
            </div>

            <Button
              onClick={() => {
                if (validateDetails()) {
                  setStep("method")
                }
              }}
              className="w-full"
            >
              Continue to Payment
            </Button>
          </>
        )}

        {step === "method" && (
          <>
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Select Payment Method</h3>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(["upi", "card", "netbanking", "wallet"] as PaymentMethod[]).map((method) => (
                  <Button
                    key={method}
                    variant={paymentMethod === method ? "default" : "outline"}
                    onClick={() => setPaymentMethod(method)}
                    className="flex flex-col items-center gap-2 h-auto py-4"
                  >
                    {renderPaymentMethodIcon(method)}
                    <span className="text-xs capitalize">{method === "netbanking" ? "Net Banking" : method}</span>
                  </Button>
                ))}
              </div>
            </div>

            <Separator />

            {paymentMethod === "upi" && (
              <div className="space-y-4">
                <h4 className="font-medium">UPI Payment</h4>
                <div className="space-y-2">
                  <Label htmlFor="upi-id">UPI ID *</Label>
                  <Input
                    id="upi-id"
                    placeholder="yourname@paytm"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className={cn(errors.upiId && "border-red-500")}
                  />
                  {errors.upiId && <p className="text-sm text-red-500">{errors.upiId}</p>}
                </div>

                {upiId && amount && (
                  <div className="flex flex-col items-center gap-3 p-4 border rounded-lg">
                    <QRCodeSVG value={generateUpiUri()} size={150} />
                    <p className="text-sm text-muted-foreground text-center">
                      Scan QR code with any UPI app to pay ₹{amount}
                    </p>
                  </div>
                )}
              </div>
            )}

            {paymentMethod === "card" && (
              <div className="space-y-4">
                <h4 className="font-medium">Card Payment</h4>
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="card-number">Card Number *</Label>
                    <Input
                      id="card-number"
                      placeholder="1234 5678 9012 3456"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                      maxLength={19}
                      className={cn(errors.cardNumber && "border-red-500")}
                    />
                    {errors.cardNumber && <p className="text-sm text-red-500">{errors.cardNumber}</p>}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="card-expiry">Expiry Date *</Label>
                      <Input
                        id="card-expiry"
                        placeholder="MM/YY"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                        maxLength={5}
                        className={cn(errors.cardExpiry && "border-red-500")}
                      />
                      {errors.cardExpiry && <p className="text-sm text-red-500">{errors.cardExpiry}</p>}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="card-cvv">CVV *</Label>
                      <Input
                        id="card-cvv"
                        placeholder="123"
                        type="password"
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, "").slice(0, 4))}
                        maxLength={4}
                        className={cn(errors.cardCvv && "border-red-500")}
                      />
                      {errors.cardCvv && <p className="text-sm text-red-500">{errors.cardCvv}</p>}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="card-name">Cardholder Name *</Label>
                    <Input
                      id="card-name"
                      placeholder="John Doe"
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value)}
                      className={cn(errors.cardName && "border-red-500")}
                    />
                    {errors.cardName && <p className="text-sm text-red-500">{errors.cardName}</p>}
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === "netbanking" && (
              <div className="space-y-4">
                <h4 className="font-medium">Net Banking</h4>
                <div className="space-y-2">
                  <Label htmlFor="bank-name">Select Your Bank *</Label>
                  <Select value={bankName} onValueChange={setBankName}>
                    <SelectTrigger id="bank-name" className={cn(errors.bankName && "border-red-500")}>
                      <SelectValue placeholder="Choose your bank" />
                    </SelectTrigger>
                    <SelectContent>
                      {banks.map((bank) => (
                        <SelectItem key={bank} value={bank}>
                          {bank}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.bankName && <p className="text-sm text-red-500">{errors.bankName}</p>}
                </div>
              </div>
            )}

            {paymentMethod === "wallet" && (
              <div className="space-y-4">
                <h4 className="font-medium">Wallet Payment</h4>
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="wallet-provider">Wallet Provider *</Label>
                    <Select value={walletProvider} onValueChange={setWalletProvider}>
                      <SelectTrigger id="wallet-provider" className={cn(errors.walletProvider && "border-red-500")}>
                        <SelectValue placeholder="Choose wallet" />
                      </SelectTrigger>
                      <SelectContent>
                        {walletProviders.map((wallet) => (
                          <SelectItem key={wallet.value} value={wallet.value}>
                            {wallet.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.walletProvider && <p className="text-sm text-red-500">{errors.walletProvider}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="wallet-number">Mobile Number / UPI ID *</Label>
                    <Input
                      id="wallet-number"
                      placeholder="9876543210 or user@paytm"
                      value={walletNumber}
                      onChange={(e) => setWalletNumber(e.target.value)}
                      className={cn(errors.walletNumber && "border-red-500")}
                    />
                    {errors.walletNumber && <p className="text-sm text-red-500">{errors.walletNumber}</p>}
                  </div>
                </div>
              </div>
            )}

            <Separator />

            <div className="space-y-4">
              <div className="flex justify-between items-center p-4 bg-muted rounded-lg">
                <span className="font-medium">Total Amount</span>
                <span className="text-xl font-bold">₹{amount}</span>
              </div>

              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Shield className="h-4 w-4" />
                Your payment is secured with 256-bit SSL encryption
              </div>

              <Button
                onClick={() => {
                  if (validatePaymentMethod()) {
                    processPayment()
                  }
                }}
                className="w-full"
                size="lg"
              >
                Pay ₹{amount} Securely
              </Button>
            </div>
          </>
        )}

        {onCancel && (
          <Button variant="outline" onClick={onCancel} className="w-full bg-transparent">
            Cancel Payment
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
