"use client"

import { t } from "@/lib/i18n"
import { useState } from "react"
import { addDays, daysBetween, forecast, pace, summary } from "@/lib/galla"
import { useGalla } from "./state"
import { Back, shortDate } from "./ui"

export function Forecast() {
  const { data, today, money, money0, go } = useGalla()
  const s = summary(data, today), p = pace(data, today)
  const until = s.cycle.left - 1 // full days between today and payday
  const lasting = until > 0 ? Math.floor(Math.max(0, s.left) / until / 100) * 100 : Math.max(0, s.left)
  const usual = p.ready ? p.perDay : Math.max(100, s.perDay)
  const [x, setX] = useState(usual)
  const f = forecast(s.left, x, p.ready ? p.days : [], today)
  const u = forecast(s.left, usual, p.ready ? p.days : [], today)
  const deep = forecast(s.left + s.savings, usual, p.ready ? p.days : [], today)
  const short = f.zero && f.zero < s.cycle.next
  const at = (d: string | null) => (d ? shortDate(d) : t("Over a year away"))

  const spent = new Map<string, number>()
  for (const e of data.entries) if (e.kind === "out" && e.date >= s.cycle.start && e.date <= today) spent.set(e.date, (spent.get(e.date) ?? 0) + e.amount)
  const gone = s.cycle.days - s.cycle.left
  const end = Math.min(gone + 45, Math.max(s.cycle.days + 2, f.late ? daysBetween(s.cycle.start, f.late) + 1 : 0, f.zero ? daysBetween(s.cycle.start, f.zero) + 2 : 0))
  const begin = s.left + s.spent, H = 150, W = 320
  const X = (n: number) => 4 + (n / end) * (W - 8), Y = (v: number) => 14 + (1 - Math.max(0, v) / Math.max(1, begin)) * (H - 14)
  let b = begin
  const past = [`${X(0)} ${Y(b)}`, ...Array.from({ length: gone + 1 }, (_, i) => `${X(i)} ${Y((b -= spent.get(addDays(s.cycle.start, i)) ?? 0))}`)]
  const stop = x > 0 ? Math.min(end, gone + Math.max(0, s.left) / x) : end
  const rest = Math.max(0, s.left - (stop - gone) * x)
  const clampX = (d: string | null) => X(d ? Math.min(end, daysBetween(s.cycle.start, d)) : end)
  const step = Math.max(500, Math.round(usual / 2000) * 100)

  return (
    <main className="view plain">
      <Back title={s.left <= 0 ? t("Your spending money is finished") : short ? t("You hit zero on {0}", [shortDate(f.zero!)]) : t("Your money lasts until payday")} />
      <p className="soft" aria-live="polite" style={{ marginTop: 4 }}>
        {s.left <= 0 ? t("Payday is {0}, in {1} days", [shortDate(s.cycle.next), s.cycle.left]) : short ? daysBetween(f.zero!, s.cycle.next) === 1 ? t("One day before payday") : t("{0} days before payday", [daysBetween(f.zero!, s.cycle.next)]) : t("{0} left when {1} comes", [money0(s.left - until * x), shortDate(s.cycle.next)])}
      </p>
      {s.left > 0 && (
        <>
          <svg className="fc" viewBox={`0 0 ${W} 192`} role="img" aria-label={t("Money left each day. {0} today.", [money(s.left)])}>
            {p.ready && f.early && <path d={`M${X(gone)} ${Y(s.left)}L${clampX(f.early)} ${H}L${clampX(f.late)} ${H}Z`} fill="var(--ink)" opacity=".1" />}
            <path d={`M4 ${H}H${W - 4}`} stroke="var(--line)" strokeWidth="1.5" />
            <path d={`M${X(s.cycle.days)} 14V${H}`} stroke="var(--soft)" strokeDasharray="2 4" />
            <path className="draw" pathLength="1" d={`M${past.join("L")}`} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round" />
            <path d={`M${X(gone)} ${Y(s.left)}L${X(stop)} ${Y(rest)}`} stroke="var(--ink)" strokeWidth="2.5" strokeDasharray="5 5" className="then" />
            <circle cx={X(gone)} cy={Y(s.left)} r="5" fill="var(--ink)" stroke="var(--bg)" strokeWidth="2" />
            {rest < 1 && <circle cx={X(stop)} cy={H} r="6" fill={short ? "var(--bad)" : "var(--ink)"} stroke="var(--bg)" strokeWidth="2" />}
            <text className="k" x={gone / end > 0.6 ? X(gone) - 6 : X(gone) + 6} y={Math.max(26, Y(s.left) - 9)} textAnchor={gone / end > 0.6 ? "end" : "start"}>{t("Today {0}", [money0(s.left)])}</text>
            <text x={Math.min(W - 40, X(s.cycle.days))} y="9" textAnchor="middle">{t("Payday {0}", [shortDate(s.cycle.next)])}</text>
            <text x="4" y={H + 18}>{shortDate(s.cycle.start)}</text>
            {rest < 1 && f.zero && X(stop) > 70 && <text className="k" x={Math.min(W - 22, X(stop))} y={H + 18} textAnchor="middle">{shortDate(f.zero)}</text>}
            {p.ready && <text x="4" y={H + 38}>{t("Shaded: where it could land, going by your past days")}</text>}
          </svg>
          <h2>{t("If I spend {0} a day", [money0(x)])}</h2>
          <small className="soft">{!p.ready ? t("An even share. Your real pace shows after 7 days") : Math.abs(x - usual) < step ? t("Your usual pace") : x < usual ? t("{0} a day less than usual", [money0(usual - x)]) : t("{0} a day more than usual", [money0(x - usual)])}</small>
          <input type="range" aria-label={t("Spending per day")} aria-valuetext={money0(x)} min={Math.floor(Math.min(usual, lasting || usual) * 0.3)} max={Math.ceil(Math.max(usual, lasting) * 1.8)} step={100} value={x} onChange={(e) => setX(Number(e.target.value))} />
          {lasting > 0 && <button className="go calm" onClick={() => setX(lasting)}>{t("Show the pace that lasts: {0}", [money0(lasting)])}</button>}
        </>
      )}
      <h2>{p.ready ? t("At your usual {0} a day", [money0(usual)]) : t("Once Galla knows your pace")}</h2>
      {p.ready ? (
        <ul className="list">
          <li className="item"><span>{t("Spending money ends")}<small>{u.zero === today ? t("Already gone") : t("Likely {0} to {1}", [at(u.early), at(u.late)])}</small></span><b>{at(u.zero)}</b></li>
          <li className="item"><span>{t("Savings gone too")}<small>{t("If no new money comes, before new bills")}</small></span><b>{at(deep.zero)}</b></li>
        </ul>
      ) : (
        <p className="soft">{t("It needs 7 days of spending to predict the day you hit zero. You have {0} so far.", [p.days.length])}</p>
      )}
      <button className="go calm" onClick={() => go("plan")}>{t("Plan my month")}</button>
      <p className="soft" style={{ marginTop: 14 }}><small>{t("This is an estimate from your own entries. It cannot foresee surprises.")}</small></p>
    </main>
  )
}
