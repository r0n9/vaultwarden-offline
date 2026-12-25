// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ChangeListener = (changes: Record<string, { newValue?: unknown }>, area: string) => void;
let listeners: ChangeListener[];
let settings: unknown;
let browserLanguage: string;

beforeEach(() => {
  vi.resetModules();
  listeners = [];
  settings = undefined;
  browserLanguage = "en-US";
  vi.stubGlobal("chrome", {
    i18n: { getUILanguage: () => browserLanguage },
    storage: {
      local: { get: async () => ({ "vwo:settings": settings }) },
      onChanged: { addListener: (listener: ChangeListener) => listeners.push(listener) },
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("content script language", () => {
  it("loads a saved preference before rendering, overriding the browser", async () => {
    settings = { language: "zh" };
    const { startLanguageSync, t } = await import("./i18n");
    await startLanguageSync(() => {});
    expect(t("密码库已锁定")).toBe("密码库已锁定");
    expect(t("更新 {0} 的密码？", ["Example"])).toBe("更新 Example 的密码？");
  });

  it("updates open page UI on preference changes and restores automatic selection", async () => {
    browserLanguage = "zh-TW";
    const { startLanguageSync, t } = await import("./i18n");
    const refresh = vi.fn();
    await startLanguageSync(refresh);
    expect(t("点击解锁")).toBe("点击解锁");
    listeners.forEach((listener) => listener({ "vwo:settings": { newValue: { language: "en" } } }, "local"));
    expect(t("点击解锁")).toBe("Click to unlock");
    expect(refresh).toHaveBeenCalledOnce();
    listeners.forEach((listener) => listener({ "vwo:settings": { newValue: { language: "system" } } }, "local"));
    expect(t("点击解锁")).toBe("点击解锁");
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("falls back to English and keeps page data untouched", async () => {
    browserLanguage = "de-DE";
    const { startLanguageSync, t } = await import("./i18n");
    await startLanguageSync(() => {});
    expect(t("用户名：{0}", ["密码 {0} <script>"])).toBe("Username: 密码 {0} <script>");
    expect(t("toString")).toBe("toString");
  });
});
