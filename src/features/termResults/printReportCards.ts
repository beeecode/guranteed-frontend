/** Opens printable report cards (reportCard.ts) in a new window and starts printing. */
import logo from "@/assets/logo.png"
import { buildReportCardsHtml, type ReportCard } from "./reportCard"

/** Returns false when the browser blocked the new window (pop-ups disabled). */
export function printReportCards(cards: ReportCard[], title: string) {
  const win = window.open("", "_blank", "width=900,height=1000")
  if (!win) return false
  win.document.open()
  win.document.write(buildReportCardsHtml(cards, new URL(logo.src, window.location.origin).href, title))
  win.document.close()
  return true
}

export const POPUP_BLOCKED_MESSAGE = "Your browser blocked the print window. Allow pop-ups for this site and try again."
