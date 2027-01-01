"use client"

import { t } from "@/lib/i18n"
import { useEffect, useRef, useState } from "react"

type Prompt = Event & { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
declare global {
  interface Window { gallaInstall?: Prompt }
}

export const installed = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** Puts Galla on the home screen, or explains how where the browser does not allow a button. Hidden once installed. */
export function InstallButton({ className = "go calm" }: { className?: string }) {
  const [show, setShow] = useState(false)
  const [help, setHelp] = useState(false)
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    setShow(!installed())
    const done = () => setShow(false)
    addEventListener("appinstalled", done)
    return () => removeEventListener("appinstalled", done)
  }, [])
  useEffect(() => {
    if (help) box.current?.showModal()
  }, [help])
  if (!show) return null
  const press = async () => {
    const offer = window.gallaInstall
    if (!offer) return setHelp(true)
    window.gallaInstall = undefined // each offer works once
    await offer.prompt()
    if ((await offer.userChoice).outcome === "accepted") setShow(false)
  }
  return (
    <>
      <button type="button" className={className} onClick={press}>{t("Install Galla")}</button>
      {help && (
        <dialog ref={box} onClose={() => setHelp(false)}>
          <h2 style={{ marginTop: 0, fontSize: 20 }}>{t("Put Galla on your home screen")}</h2>
          <ol style={{ margin: "8px 0 0", paddingLeft: 20 }}>
            {(isApple()
              ? ["Tap the Share button, the square with an arrow pointing up", "Scroll down and tap Add to Home Screen", "Tap Add, then open Galla from its new icon"]
              : ["Open the browser menu, the three dots", "Tap Install app or Add to Home screen", "Open Galla from its new icon"]
            ).map((x) => <li key={x} style={{ marginTop: 6 }}>{t(x)}</li>)}
          </ol>
          <button type="button" className="go" autoFocus onClick={() => box.current?.close()}>{t("Got it")}</button>
        </dialog>
      )}
    </>
  )
}
