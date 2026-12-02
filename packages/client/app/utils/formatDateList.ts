import { formatDate } from "./filters";

/** "a", "a en b", "a, b en c" */
function joinDutch(parts: string[]) {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} en ${parts.at(-1)}`;
}

/**
 * De speeldagen als korte opsomming, per maand gegroepeerd; de dagen hoeven
 * niet aaneen te sluiten. Het jaar staat alleen achter de laatste maand van dat jaar.
 * - één dag: "maandag 21 december 2026"
 * - meer: "21, 22 en 30 december 2026" of "30 december 2026, 2 en 3 januari 2027"
 */
export function formatDateList(dates: Date[]): string {
  const days = [...new Set(dates.filter(Boolean).map((date) => formatDate(date, "yyyy-MM-dd")))].sort();
  if (!days.length) return "";
  if (days.length === 1) return formatDate(new Date(`${days[0]}T12:00`), "EEEE d MMMM yyyy");

  // per maand: de dagnummers
  const months = new Map<string, string[]>();
  for (const day of days) {
    const month = day.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), String(+day.slice(8))]);
  }

  const monthKeys = [...months.keys()];
  const groups = monthKeys.map((month, index) => {
    const date = new Date(`${month}-01T12:00`);
    const lastOfYear = monthKeys[index + 1]?.slice(0, 4) !== month.slice(0, 4);
    return `${joinDutch(months.get(month)!)} ${formatDate(date, lastOfYear ? "MMMM yyyy" : "MMMM")}`;
  });
  return groups.join(", ");
}
