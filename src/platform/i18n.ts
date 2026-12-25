import { normalizeLanguage, setLanguage, type Locale } from "@/core/i18n";
import { StorageKeys } from "@/core/state/storage-keys";
import type { KeyValueStore } from "@/core/state/storage.port";
import { api, storage } from "./browser-api";

/** Read persisted preferences on each worker event, including after a cold start. */
export async function loadLanguage(local: KeyValueStore = storage.local): Promise<Locale> {
  const settings = await local.get<{ language?: unknown }>(StorageKeys.Settings);
  return setLanguage(normalizeLanguage(settings?.language), api().i18n.getUILanguage());
}
