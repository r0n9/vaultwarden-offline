import { normalizeLanguage, resolveLocale, type Locale } from "@/core/i18n/locale";
import { StorageKeys } from "@/core/state/storage-keys";
import english from "./locales/en.json";

declare const browser: typeof chrome | undefined;

const extension = typeof browser === "undefined" ? chrome : browser;
let locale: Locale = resolveLocale("system", extension.i18n?.getUILanguage() ?? navigator.language);

/** A small content-only catalog keeps injected scripts independent of the popup bundle. */
export function t(message: string, values: readonly unknown[] = []): string {
  const dictionary: Record<string, string> = english;
  const template = locale === "en" && Object.hasOwn(dictionary, message) ? dictionary[message]! : message;
  return template.replace(/\{(\d+)\}/g, (placeholder: string, index: string) =>
    Number(index) < values.length ? String(values[Number(index)]) : placeholder,
  );
}

export function startLanguageSync(onChange: () => void): Promise<void> {
  const apply = (settings: unknown) => {
    const language = settings != null && typeof settings === "object" && "language" in settings ? settings.language : undefined;
    const next = resolveLocale(normalizeLanguage(language), extension.i18n?.getUILanguage() ?? navigator.language);
    if (next !== locale) {
      locale = next;
      onChange();
    }
  };
  extension.storage?.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[StorageKeys.Settings] != null) {
      apply(changes[StorageKeys.Settings]?.newValue);
    }
  });
  return extension.storage?.local.get(StorageKeys.Settings).then((data) => {
    apply(data[StorageKeys.Settings]);
  }) ?? Promise.resolve();
}
