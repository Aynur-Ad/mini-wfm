export function homeDay(generatedAt: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(generatedAt));
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function chartDay(date: string, language: "tr" | "en"): string {
  const parts = new Intl.DateTimeFormat(language === "tr" ? "tr-TR" : "en-GB", {
    timeZone: "Europe/Istanbul",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).formatToParts(new Date(date + "T12:00:00Z"));
  const part = (type: string) =>
    parts.find((value) => value.type === type)!.value;
  return `${part("weekday")} ${part("day")} ${part("month")}`;
}
