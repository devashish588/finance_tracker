"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { currencies, getUserCurrency, setUserCurrency } from "@/lib/currency-utils"

export function CurrencySelector() {
  const [selectedCurrency, setSelectedCurrency] = useState("INR")

  // Load currency from localStorage on mount
  useEffect(() => {
    setSelectedCurrency(getUserCurrency())
  }, [])

  const handleCurrencyChange = (code: string) => {
    setSelectedCurrency(code)
    setUserCurrency(code)
    // Reload the page to apply changes
    window.location.reload()
  }

  const currencySymbol = currencies.find((c) => c.code === selectedCurrency)?.symbol || "₹"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 px-3">
          {currencySymbol} {selectedCurrency}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Select Currency</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {currencies.map((currency) => (
          <DropdownMenuItem
            key={currency.code}
            className="flex items-center justify-between"
            onClick={() => handleCurrencyChange(currency.code)}
          >
            <span>
              {currency.symbol} {currency.name}
            </span>
            {selectedCurrency === currency.code && <span className="text-primary">✓</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
