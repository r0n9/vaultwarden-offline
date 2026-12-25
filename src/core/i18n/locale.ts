export type LanguagePreference = "system" | "zh" | "en";
export type Locale = "zh" | "en";

export function normalizeLanguage(value: unknown): LanguagePreference {
  return value === "zh" || value === "en" ? value : "system";
}

export function resolveLocale(preference: LanguagePreference, browserLanguage: string): Locale {
  return preference === "system" ? (/^zh(?:[-_]|$)/i.test(browserLanguage) ? "zh" : "en") : preference;
}
