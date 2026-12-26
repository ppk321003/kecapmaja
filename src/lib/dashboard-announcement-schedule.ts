export type AnnouncementActivationMode = "manual" | "monthly_day" | "date_range";

export interface AnnouncementActivation {
  is_active: boolean;
  activation_mode: AnnouncementActivationMode;
  activation_day_of_month: number | null;
  activation_start_date: string | null;
  activation_end_date: string | null;
}

export function getJakartaDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function isAnnouncementActiveOnDate(
  announcement: AnnouncementActivation,
  dateKey: string,
): boolean {
  if (announcement.activation_mode === "monthly_day") {
    return announcement.activation_day_of_month === Number(dateKey.slice(-2));
  }
  if (announcement.activation_mode === "date_range") {
    return Boolean(
      announcement.activation_start_date
      && announcement.activation_end_date
      && announcement.activation_start_date <= dateKey
      && dateKey <= announcement.activation_end_date
    );
  }
  return announcement.is_active;
}
