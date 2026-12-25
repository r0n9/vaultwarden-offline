import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "svelte/compiler";

import { createMemoryStorage } from "@/core/state/storage.port";
import { getSettings, saveSettings, validateMasterPassword } from "@/core/vault/vault.service";
import english from "./en.json";
import contentEnglish from "@/content/locales/en.json";
import { normalizeLanguage, resolveLocale, setLanguage, t } from "./index";

afterEach(() => setLanguage("zh", "zh-CN"));

describe("language selection", () => {
  it.each(["zh", "zh-CN", "zh-TW", "zh-HK", "zh_Hans", "ZH-cn"])("uses Chinese for %s", (language) => {
    expect(resolveLocale("system", language)).toBe("zh");
  });

  it.each(["en-US", "fr-FR", "ja", "", "zho"])("falls back to English for %s", (language) => {
    expect(resolveLocale("system", language)).toBe("en");
  });

  it("manual choices override the browser and invalid preferences use automatic selection", () => {
    expect(resolveLocale("zh", "en-US")).toBe("zh");
    expect(resolveLocale("en", "zh-CN")).toBe("en");
    expect(normalizeLanguage(undefined)).toBe("system");
    expect(normalizeLanguage("fr")).toBe("system");
  });

  it("persists manual language while preserving unrelated settings", async () => {
    const storage = createMemoryStorage();
    await saveSettings(storage, { language: "en", theme: "dark" });
    await saveSettings(storage, { vaultTimeout: 30 });
    expect(await getSettings(storage)).toMatchObject({ language: "en", theme: "dark", vaultTimeout: 30 });
    await saveSettings(storage, { language: "system" });
    expect((await getSettings(storage)).language).toBe("system");
  });

  it("localizes validation errors with the selected language", () => {
    setLanguage("en", "zh-CN");
    expect(validateMasterPassword("abc")).toBe("At least 8 characters are required; currently 3");
    setLanguage("zh", "en-US");
    expect(validateMasterPassword("abc")).toBe("至少 8 位，当前 3 位");
  });
});

describe("translation catalogs", () => {
  it("keeps the small injected-script catalog consistent with the main catalog", () => {
    for (const [key, value] of Object.entries(contentEnglish)) {
      expect((english as Record<string, string>)[key], key).toBe(value);
    }
  });
  it("preserves substitutions as data and supports repeated placeholders", () => {
    setLanguage("en", "en");
    expect(t("没有匹配「{0}」的条目。", ["密码 {0} <script>"])).toBe("No items matching “密码 {0} <script>”.");
    expect(t("Unknown {0} / {0}", ["$&"])).toBe("Unknown $& / $&");
    expect(t("Missing {1}", [1])).toBe("Missing {1}");
    expect(t("toString")).toBe("toString");
  });

  it("keeps all placeholders in English and contains no untranslated Chinese", () => {
    for (const [key, value] of Object.entries(english)) {
      const placeholders = (text: string) => [...text.matchAll(/\{\d+\}/g)].map((match) => match[0]).sort();
      expect(placeholders(value), key).toEqual(placeholders(key));
      expect(value, key).not.toMatch(/[\u3400-\u9fff]/);
      expect(value.trim(), key).not.toBe("");
    }
  });

  it("provides an English translation for every literal translation call", () => {
    const root = resolve(import.meta.dirname, "../..");
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = resolve(dir, entry.name);
      return entry.isDirectory() ? walk(path) : [path];
    });
    for (const file of walk(root)) {
      if (!/\.(ts|svelte)$/.test(file) || file.endsWith(".spec.ts")) continue;
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/\bt\(("(?:[^"\\]|\\.)*")/g)) {
        const key = JSON.parse(match[1]!) as string;
        expect(Object.hasOwn(english, key), `${file}: ${key}`).toBe(true);
      }
    }
  });

  it("leaves no hardcoded Chinese text in popup markup except the language choice", () => {
    const root = resolve(import.meta.dirname, "../../popup");
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = resolve(dir, entry.name);
      return entry.isDirectory() ? walk(path) : [path];
    });
    for (const file of walk(root).filter((path) => path.endsWith(".svelte"))) {
      const visit = (node: unknown): void => {
        if (node == null || typeof node !== "object") return;
        const value = node as Record<string, unknown>;
        if (value.type === "Comment") return;
        if (value.type === "Text" && typeof value.data === "string" && /[\u3400-\u9fff]/.test(value.data)) {
          expect(value.data.trim(), file).toBe("中文");
        }
        for (const child of Object.values(value)) {
          if (Array.isArray(child)) child.forEach(visit);
          else if (child != null && typeof child === "object") visit(child);
        }
      };
      visit(parse(readFileSync(file, "utf8")).html);
    }
  });
});
