import { type Age, getAge } from "../../core/domain/getAge"
import type { Lunchbox } from "../../core/domain/lunchbox"
import { m } from "../../paraglide/messages.js"
import { formatWhole } from "../formatWhole"

/** "Usada ontem" or, for one that was never used, "Salva há 2 semanas". Only while rendering. */
export function getAgeText({ savedAt, lastUsedAt }: Lunchbox, now: Date): string {
  const when = describe(getAge(lastUsedAt ?? savedAt, now))
  return lastUsedAt === null ? m.lunchbox_saved({ when }) : m.lunchbox_used({ when })
}

function describe(age: Age): string {
  switch (age.unit) {
    case "today":
      return m.age_today()
    case "yesterday":
      return m.age_yesterday()
    case "days":
      return m.age_days({ count: formatWhole(age.count) })
    case "lastWeek":
      return m.age_last_week()
    case "weeks":
      return m.age_weeks({ count: formatWhole(age.count) })
    case "months":
      return age.count === 1 ? m.age_month() : m.age_months({ count: formatWhole(age.count) })
    case "years":
      return age.count === 1 ? m.age_year() : m.age_years({ count: formatWhole(age.count) })
  }
}
