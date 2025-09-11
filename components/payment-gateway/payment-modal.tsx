"use client"

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import PaymentGateway from "./payment-gateway"

interface PaymentModalProps {
  isOpen: boolean
  onClose: () => void
  onPaymentComplete?: (transactionId: string, paymentData: any) => void
  prefilledData?: {
    amount?: number
    description?: string
    category?: string
    merchantName?: string
  }
}

export default function PaymentModal({ isOpen, onClose, onPaymentComplete, prefilledData }: PaymentModalProps) {
  const handlePaymentComplete = (transactionId: string, paymentData: any) => {
    if (onPaymentComplete) {
      onPaymentComplete(transactionId, paymentData)
    }
    // Keep modal open to show success state
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>Payment Gateway</DialogTitle>
        </DialogHeader>
        <PaymentGateway onPaymentComplete={handlePaymentComplete} onCancel={onClose} prefilledData={prefilledData} />
      </DialogContent>
    </Dialog>
  )
}
