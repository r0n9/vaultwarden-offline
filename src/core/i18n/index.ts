import english from "./en.json";
import chinese from "./zh.json";

import { resolveLocale, type LanguagePreference, type Locale } from "./locale";
export { normalizeLanguage, resolveLocale, type LanguagePreference, type Locale } from "./locale";

let locale: Locale = resolveLocale("system", typeof navigator === "undefined" ? "en" : navigator.language);

export function setLanguage(preference: LanguagePreference, browserLanguage: string): Locale {
  locale = resolveLocale(preference, browserLanguage);
  return locale;
}

export function getLocale(): Locale {
  return locale;
}

/** Chinese source messages are stable keys; substitutions never become translation keys. */
export function translate(message: string, values: readonly unknown[] = [], language: Locale = locale): string {
  const dictionary: Record<string, string> = language === "en" ? english : chinese;
  const template = Object.hasOwn(dictionary, message) ? dictionary[message]! : message;
  return template.replace(/\{(\d+)\}/g, (placeholder: string, index: string) =>
    Number(index) < values.length ? String(values[Number(index)]) : placeholder,
  );
}

export const t = translate;
