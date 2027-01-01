import type { Metadata, Viewport } from "next"
import type { ReactNode } from "react"
import "@fontsource-variable/anek-latin/wdth.css"
import "@fontsource-variable/anek-devanagari/wdth.css"
import { catchInstall } from "@/lib/install-script"
import { earlyPaint } from "@/lib/wall"
import "./globals.css"

export const metadata: Metadata = {
  title: "Galla",
  description: "Know what you can spend today, and the day your money runs out. Free, private, works offline.",
  icons: { icon: "/icon-192.png", apple: "/icon-180.png" },
  appleWebApp: { capable: true, title: "Galla", statusBarStyle: "black-translucent" },
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ff8426" }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: `${catchInstall};${earlyPaint}` }} />
        {children}
      </body>
    </html>
  )
}
