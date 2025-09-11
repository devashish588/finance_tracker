"use client"

import type React from "react"

import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import { Camera, Upload, FileText, X, Check, Loader2 } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

interface ReceiptScannerProps {
  onReceipt: (data: any) => void
}

export function ReceiptScanner({ onReceipt }: ReceiptScannerProps) {
  const [activeTab, setActiveTab] = useState<"camera" | "upload">("upload")
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [capturedImage, setCapturedImage] = useState<string | null>(null)
  const [ocrResult, setOcrResult] = useState<any | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { toast } = useToast()

  const openScanner = () => {
    setIsOpen(true)
    setOcrResult(null)
    setCapturedImage(null)
    if (activeTab === "camera") {
      startCamera()
    }
  }

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
    } catch (error) {
      console.error("Error accessing camera:", error)
      toast({
        title: "Camera Error",
        description: "Could not access your camera",
        variant: "destructive",
      })
      setActiveTab("upload")
    }
  }

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream
      const tracks = stream.getTracks()
      tracks.forEach((track) => track.stop())
      videoRef.current.srcObject = null
    }
  }

  const captureImage = () => {
    if (videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext("2d")
      if (context) {
        canvasRef.current.width = videoRef.current.videoWidth
        canvasRef.current.height = videoRef.current.videoHeight
        context.drawImage(videoRef.current, 0, 0, canvasRef.current.width, canvasRef.current.height)
        const imageDataUrl = canvasRef.current.toDataURL("image/jpeg")
        setCapturedImage(imageDataUrl)
        stopCamera()
      }
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = () => {
        setCapturedImage(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const processImage = async () => {
    if (!capturedImage) return

    setIsLoading(true)

    try {
      // In a real app, you would send the image to an OCR service
      // For this demo, we'll simulate OCR processing

      await new Promise((resolve) => setTimeout(resolve, 2000)) // Simulate processing delay

      // Simulate OCR result
      const simulatedResult = {
        merchant: "Grocery Store",
        date: new Date().toISOString().split("T")[0],
        total: Math.floor(Math.random() * 10000) / 100,
        items: [
          { description: "Milk", price: 1.99 },
          { description: "Bread", price: 2.49 },
          { description: "Eggs", price: 3.99 },
        ],
      }

      setOcrResult(simulatedResult)
    } catch (error) {
      console.error("Error processing receipt:", error)
      toast({
        title: "Processing Error",
        description: "Failed to process receipt",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleTabChange = (value: string) => {
    const tab = value as "camera" | "upload"
    setActiveTab(tab)

    if (tab === "camera") {
      setTimeout(() => {
        startCamera()
      }, 100)
    } else {
      stopCamera()
    }
  }

  const handleSubmit = () => {
    if (ocrResult) {
      onReceipt({
        description: `Purchase at ${ocrResult.merchant}`,
        amount: ocrResult.total,
        category: "shopping",
        date: ocrResult.date,
        type: "expense",
      })
      setIsOpen(false)
      toast({
        title: "Receipt Processed",
        description: "Receipt data has been extracted successfully",
      })
    }
  }

  const handleCancel = () => {
    setIsOpen(false)
    stopCamera()
  }

  const retryCapture = () => {
    setCapturedImage(null)
    setOcrResult(null)
    if (activeTab === "camera") {
      startCamera()
    }
  }

  return (
    <>
      <Button onClick={openScanner} className="w-full flex items-center gap-2">
        <Camera className="h-4 w-4" />
        Scan Receipt
      </Button>

      <Dialog open={isOpen} onOpenChange={handleCancel}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Scan Receipt</DialogTitle>
          </DialogHeader>

          {!capturedImage ? (
            <Tabs defaultValue={activeTab} value={activeTab} onValueChange={handleTabChange}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="camera">Use Camera</TabsTrigger>
                <TabsTrigger value="upload">Upload Image</TabsTrigger>
              </TabsList>

              <TabsContent value="camera" className="space-y-4">
                <div className="relative aspect-video overflow-hidden rounded-lg border bg-muted">
                  <video ref={videoRef} autoPlay playsInline className="h-full w-full object-cover" />
                </div>
                <Button onClick={captureImage} className="w-full">
                  Capture
                </Button>
              </TabsContent>

              <TabsContent value="upload" className="space-y-4">
                <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-8">
                  <Upload className="h-8 w-8 text-muted-foreground" />
                  <div className="text-center">
                    <p className="text-sm font-medium">Upload a receipt image</p>
                    <p className="text-xs text-muted-foreground">JPG, PNG or HEIC up to 10MB</p>
                  </div>
                  <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
                    Choose File
                  </Button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/*"
                    className="hidden"
                  />
                </div>
              </TabsContent>
            </Tabs>
          ) : ocrResult ? (
            <div className="space-y-4">
              <div className="rounded-lg border bg-card p-4">
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm font-medium">Merchant:</span>
                    <span>{ocrResult.merchant}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm font-medium">Date:</span>
                    <span>{ocrResult.date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm font-medium">Total:</span>
                    <span className="font-bold">₹{ocrResult.total.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="flex space-x-2">
                <Button variant="outline" onClick={retryCapture} className="flex-1">
                  Retry
                </Button>
                <Button onClick={handleSubmit} className="flex-1">
                  <Check className="mr-2 h-4 w-4" />
                  Use Receipt
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative aspect-video overflow-hidden rounded-lg border">
                <img src={capturedImage || "/placeholder.svg"} alt="Receipt" className="h-full w-full object-contain" />
              </div>

              <div className="flex space-x-2">
                <Button variant="outline" onClick={retryCapture} className="flex-1">
                  <X className="mr-2 h-4 w-4" />
                  Retake
                </Button>
                <Button onClick={processImage} disabled={isLoading} className="flex-1">
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <FileText className="mr-2 h-4 w-4" />
                      Process Receipt
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          <canvas ref={canvasRef} className="hidden" />
        </DialogContent>
      </Dialog>
    </>
  )
}
