"use client"

import type React from "react"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import { initDB } from "@/lib/db"
import { Eye, EyeOff, Mail, Lock, UserIcon, ArrowRight } from "lucide-react"
import { FcGoogle } from "react-icons/fc"
import { FaSpinner } from "react-icons/fa"
import { usePasswordStrength } from "@/hooks/use-password-strength"
import { Progress } from "@/components/ui/progress"

interface AuthFormProps {
  onSuccess: (user: any) => void
}

export function AuthForm({ onSuccess }: AuthFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [activeTab, setActiveTab] = useState<"login" | "register">("login")
  const { toast } = useToast()

  // Login state
  const [loginData, setLoginData] = useState({
    email: "",
    password: "",
  })

  // Register state
  const [registerData, setRegisterData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  })

  // Password strength check
  const { strength, message, color } = usePasswordStrength(registerData.password)

  const handleLoginChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setLoginData((prev) => ({ ...prev, [name]: value }))
  }

  const handleRegisterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setRegisterData((prev) => ({ ...prev, [name]: value }))
  }

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    try {
      // In a real app, you would validate credentials against a server
      const db = await initDB()
      const users = await db.getAll("users")

      const user = users.find(
        (u) => u.email === loginData.email && u.password === loginData.password, // In real app, use proper password hashing
      )

      if (user) {
        localStorage.setItem("finance_tracker_user", JSON.stringify(user))
        toast({
          title: "Logged in successfully",
          description: `Welcome back, ${user.name}!`,
        })
        onSuccess(user)
      } else {
        toast({
          title: "Login failed",
          description: "Invalid email or password",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Login error:", error)
      toast({
        title: "Login failed",
        description: "An unexpected error occurred",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    try {
      // Validation
      if (registerData.password !== registerData.confirmPassword) {
        toast({
          title: "Registration failed",
          description: "Passwords do not match",
          variant: "destructive",
        })
        return
      }

      if (strength < 2) {
        toast({
          title: "Registration failed",
          description: "Please use a stronger password",
          variant: "destructive",
        })
        return
      }

      // In a real app, you would send this to a server and store hashed passwords
      const db = await initDB()

      // Check if user already exists
      const users = await db.getAll("users")
      const existingUser = users.find((u) => u.email === registerData.email)

      if (existingUser) {
        toast({
          title: "Registration failed",
          description: "Email is already registered",
          variant: "destructive",
        })
        setIsLoading(false)
        return
      }

      // Create new user
      const newUser = {
        id: Date.now().toString(),
        name: registerData.name,
        email: registerData.email,
        password: registerData.password, // In real app, use proper password hashing
        profileImage: null,
        createdAt: new Date().toISOString(),
      }

      await db.add("users", newUser)

      // Create default account for the user
      await db.add("accounts", {
        userId: newUser.id,
        name: "Default Account",
        type: "savings",
        balance: 0,
        isDefault: true,
        createdAt: new Date().toISOString(),
      })

      toast({
        title: "Registration successful",
        description: "Your account has been created",
      })

      // Auto-login after registration
      localStorage.setItem("finance_tracker_user", JSON.stringify(newUser))
      onSuccess(newUser)
    } catch (error) {
      console.error("Registration error:", error)
      toast({
        title: "Registration failed",
        description: "An unexpected error occurred",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoogleSignIn = async () => {
    setIsLoading(true)

    try {
      // In a real app, this would redirect to Google OAuth flow
      // For demo purposes, we'll simulate a Google sign-in

      toast({
        title: "Google Sign-in",
        description: "This would connect to Google in a real app",
      })

      // Simulate successful sign-in after a delay
      setTimeout(() => {
        const mockUser = {
          id: "google-" + Date.now().toString(),
          name: "Google User",
          email: "user@gmail.com",
          profileImage: "https://lh3.googleusercontent.com/a/default-user=s120",
          createdAt: new Date().toISOString(),
        }

        localStorage.setItem("finance_tracker_user", JSON.stringify(mockUser))
        onSuccess(mockUser)
        setIsLoading(false)
      }, 1500)
    } catch (error) {
      console.error("Google sign-in error:", error)
      toast({
        title: "Sign-in failed",
        description: "An unexpected error occurred",
        variant: "destructive",
      })
      setIsLoading(false)
    }
  }

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader className="space-y-1">
        <CardTitle className="text-2xl font-bold">Personal Finance Tracker</CardTitle>
        <CardDescription>
          {activeTab === "login"
            ? "Sign in to manage your finances"
            : "Create an account to start tracking your finances"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <Button
            variant="outline"
            className="w-full flex items-center justify-center gap-2"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
          >
            {isLoading ? <FaSpinner className="animate-spin" /> : <FcGoogle className="text-xl" />}
            Continue with Google
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border"></div>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">or continue with</span>
            </div>
          </div>

          <Tabs
            defaultValue="login"
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as "login" | "register")}
          >
            <TabsList className="grid grid-cols-2 w-full">
              <TabsTrigger value="login">Login</TabsTrigger>
              <TabsTrigger value="register">Register</TabsTrigger>
            </TabsList>

            <TabsContent value="login" className="space-y-4">
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="login-email"
                      name="email"
                      type="email"
                      placeholder="name@example.com"
                      value={loginData.email}
                      onChange={handleLoginChange}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-password">Password</Label>
                    <a href="#" className="text-xs text-primary hover:underline">
                      Forgot password?
                    </a>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={loginData.password}
                      onChange={handleLoginChange}
                      className="pl-9"
                      required
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1 h-7 w-7"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      <span className="sr-only">{showPassword ? "Hide password" : "Show password"}</span>
                    </Button>
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <FaSpinner className="mr-2 h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign In
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="register" className="space-y-4">
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="register-name">Full Name</Label>
                  <div className="relative">
                    <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="register-name"
                      name="name"
                      type="text"
                      placeholder="John Doe"
                      value={registerData.name}
                      onChange={handleRegisterChange}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="register-email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="register-email"
                      name="email"
                      type="email"
                      placeholder="name@example.com"
                      value={registerData.email}
                      onChange={handleRegisterChange}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="register-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="register-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={registerData.password}
                      onChange={handleRegisterChange}
                      className="pl-9"
                      required
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1 h-7 w-7"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      <span className="sr-only">{showPassword ? "Hide password" : "Show password"}</span>
                    </Button>
                  </div>

                  {registerData.password && (
                    <div className="mt-2 space-y-1">
                      <Progress value={strength * 25} className="h-1" indicatorClassName={`bg-${color}-500`} />
                      <p className={`text-xs text-${color}-500`}>{message}</p>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="register-confirm-password">Confirm Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="register-confirm-password"
                      name="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={registerData.confirmPassword}
                      onChange={handleRegisterChange}
                      className={`pl-9 ${
                        registerData.confirmPassword && registerData.password !== registerData.confirmPassword
                          ? "border-red-500"
                          : ""
                      }`}
                      required
                    />
                  </div>
                  {registerData.confirmPassword && registerData.password !== registerData.confirmPassword && (
                    <p className="text-xs text-red-500">Passwords do not match</p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <FaSpinner className="mr-2 h-4 w-4 animate-spin" />
                      Creating account...
                    </>
                  ) : (
                    <>
                      Create Account
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </div>
      </CardContent>
    </Card>
  )
}
