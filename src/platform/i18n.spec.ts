import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let settings: unknown;
let browserLanguage: string;

beforeEach(() => {
  vi.resetModules();
  settings = undefined;
  browserLanguage = "en-US";
  vi.stubGlobal("chrome", {
    runtime: { id: "test" },
    i18n: { getUILanguage: () => browserLanguage },
    storage: { local: { get: async () => ({ "vwo:settings": settings }) } },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("persisted language initialization", () => {
  it("uses the browser UI language when no preference is saved", async () => {
    browserLanguage = "zh-CN";
    const { loadLanguage } = await import("./i18n");
    expect(await loadLanguage()).toBe("zh");
    browserLanguage = "fr-FR";
    expect(await loadLanguage()).toBe("en");
  });

  it("restores the manual selection after a worker cold start", async () => {
    settings = { language: "zh" };
    const first = await import("./i18n");
    expect(await first.loadLanguage()).toBe("zh");
    vi.resetModules();
    const restarted = await import("./i18n");
    const { t } = await import("@/core/i18n");
    expect(await restarted.loadLanguage()).toBe("zh");
    expect(t("打开密码库")).toBe("打开密码库");
    settings = { language: "en" };
    await restarted.loadLanguage();
    expect(t("打开密码库")).toBe("Open the vault");
  });
});
