"use client"

import { useEffect, useState } from "react"

interface PasswordStrengthResult {
  strength: number // 0-4 (0: none, 1: weak, 2: fair, 3: good, 4: strong)
  message: string
  color: string
}

export function usePasswordStrength(password: string): PasswordStrengthResult {
  const [result, setResult] = useState<PasswordStrengthResult>({
    strength: 0,
    message: "",
    color: "gray",
  })

  useEffect(() => {
    if (!password) {
      setResult({ strength: 0, message: "", color: "gray" })
      return
    }

    // Check password strength
    let strength = 0
    let message = ""
    let color = "red"

    // Length check
    if (password.length >= 8) {
      strength += 1
    }

    // Contains numbers
    if (/\d/.test(password)) {
      strength += 1
    }

    // Contains lowercase letters
    if (/[a-z]/.test(password)) {
      strength += 1
    }

    // Contains uppercase letters or special characters
    if (/[A-Z]/.test(password) || /[^a-zA-Z0-9]/.test(password)) {
      strength += 1
    }

    // Set message based on strength
    switch (strength) {
      case 0:
      case 1:
        message = "Weak password"
        color = "red"
        break
      case 2:
        message = "Fair password"
        color = "orange"
        break
      case 3:
        message = "Good password"
        color = "yellow"
        break
      case 4:
        message = "Strong password"
        color = "green"
        break
    }

    setResult({ strength, message, color })
  }, [password])

  return result
}
