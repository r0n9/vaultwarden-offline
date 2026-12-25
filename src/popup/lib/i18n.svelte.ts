import { getLocale, translate, type Locale } from "@/core/i18n";
import { addListener, api } from "@/platform/browser-api";
import { loadLanguage } from "@/platform/i18n";
import { StorageKeys } from "@/core/state/storage-keys";

let locale = $state<Locale>(getLocale());

export function t(message: string, values: readonly unknown[] = []): string {
  return translate(message, values, locale);
}

export function currentLocale(): string {
  return locale === "zh" ? "zh-CN" : "en";
}

export async function refreshLanguage(): Promise<void> {
  locale = await loadLanguage();
  document.documentElement.lang = currentLocale();
}

export function watchLanguage(): () => void {
  return addListener(api().storage.onChanged, (changes, area) => {
    if (area === "local" && changes[StorageKeys.Settings] != null) {
      void refreshLanguage();
    }
  });
}
