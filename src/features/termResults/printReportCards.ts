/** Opens printable report sheets (reportCard.ts) in a new window and starts printing. */
import logo from "@/assets/logo.png"
import { buildReportCardsHtml, type ReportCard } from "./reportCard"

const logoUrl = () => new URL(logo.src, window.location.origin).href

/** Returns false when the browser blocked the new window (pop-ups disabled). */
export function printReportCards(cards: ReportCard[], title: string) {
  const win = window.open("", "_blank", "width=900,height=1000")
  if (!win) return false
  win.document.open()
  win.document.write(buildReportCardsHtml(cards, logoUrl(), title))
  win.document.close()
  return true
}

/**
 * Like printReportCards, for sheets that need data first (passport photos). The window is
 * opened straight away, while the click still counts, so pop-up blockers allow it; it shows
 * "Preparing…" until `prepare` resolves. Returns false when the window was blocked; when
 * `prepare` fails the window is closed and the error is passed on.
 */
export async function printReportCardsAfter(prepare: () => Promise<ReportCard[]>, title: string) {
  const win = window.open("", "_blank", "width=900,height=1000")
  if (!win) return false
  win.document.open()
  win.document.write('<!doctype html><title>Preparing report sheets…</title><p style="font-family:Arial,sans-serif;padding:24px;color:#334155">Preparing report sheets…</p>')
  win.document.close()
  try {
    const cards = await prepare()
    if (win.closed) return true
    win.document.open()
    win.document.write(buildReportCardsHtml(cards, logoUrl(), title))
    win.document.close()
    return true
  } catch (error) {
    win.close()
    throw error
  }
}

export const POPUP_BLOCKED_MESSAGE = "Your browser blocked the print window. Allow pop-ups for this site and try again."
