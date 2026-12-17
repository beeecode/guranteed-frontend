/**
 * Arranging a class's subjects on its report sheets (migration 020, client decision 2026-12-17).
 * The order is saved per class and used on the broadsheet, printed report sheets and students'
 * reports for every term. An alphabetical order is saved as "no order", so subjects the class
 * starts taking later simply fall into place.
 */

export interface NamedSubject { id: number; name: string }

/** The list with the item at `index` moved `delta` places (stays put at either end). */
export function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const target = index + delta
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list]
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item as T)
  return next
}

export function alphabetical<T extends NamedSubject>(subjects: readonly T[]): T[] {
  return [...subjects].sort((a, b) => a.name.localeCompare(b.name))
}

/** Subject IDs to save: empty when the order is plain A–Z (back to the default). */
export function orderToSave(subjects: readonly NamedSubject[]): number[] {
  const ids = subjects.map((subject) => subject.id)
  const sorted = alphabetical(subjects).map((subject) => subject.id)
  return ids.every((id, index) => id === sorted[index]) ? [] : ids
}

export function sameOrder(a: readonly NamedSubject[], b: readonly NamedSubject[]): boolean {
  return a.length === b.length && a.every((subject, index) => subject.id === b[index]?.id)
}
