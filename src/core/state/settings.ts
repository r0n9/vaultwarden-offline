/**
 * 锁定超时设置。
 *
 * 数值型 = 无操作多少**分钟**后锁定；其余为特殊触发方式。
 */
import { normalizeLanguage, type LanguagePreference } from "@/core/i18n/locale";

export const VaultTimeoutType = {
  /** popup 关闭即锁定，最严格。 */
  Immediately: "immediately",
  /** 仅浏览器重启时锁定（session 存储自然清空）。 */
  OnRestart: "onRestart",
  /** 系统进入空闲状态时锁定。 */
  OnIdle: "onIdle",
  /** 永不自动锁定。 */
  Never: "never",
} as const;

export type VaultTimeoutType = (typeof VaultTimeoutType)[keyof typeof VaultTimeoutType];

export type VaultTimeout = number | VaultTimeoutType;

/**
 * 超时后的动作。
 *
 * lock  丢弃内存密钥，密文留在本地，输主密码可再次解锁
 * clear 直接销毁本地密码库 —— 数据不可恢复，仅适合已另存导出备份的用户
 */
export const VaultTimeoutAction = {
  Lock: "lock",
  Clear: "clear",
} as const;

export type VaultTimeoutAction = (typeof VaultTimeoutAction)[keyof typeof VaultTimeoutAction];

/** 外观：跟随系统 / 强制浅色 / 强制深色。 */
export const AppearanceTheme = {
  System: "system",
  Light: "light",
  Dark: "dark",
} as const;

export type AppearanceTheme = (typeof AppearanceTheme)[keyof typeof AppearanceTheme];

export const APPEARANCE_OPTIONS: ReadonlyArray<{ value: AppearanceTheme; label: string }> = [
  { value: AppearanceTheme.System, label: "跟随系统" },
  { value: AppearanceTheme.Light, label: "浅色" },
  { value: AppearanceTheme.Dark, label: "深色" },
];

/**
 * 站点图标获取方式。
 *
 * off         一个网络请求都不发，全部显示按类型的默认图标
 * sameOrigin  只向你正在访问的那个站点要它自己的图标（同源，不产生新的信息披露）
 * thirdParty  同源失败后回退 Google s2 / DuckDuckGo
 *
 * 默认 `sameOrigin`：第三方回退会把**密码库里保存的域名**连同本机 IP 发给
 * Google / DuckDuckGo，这与本扩展「数据不出设备」的对外主张冲突，因此必须由
 * 用户显式开启，不能默认替他做主。
 */
export const FaviconMode = {
  Off: "off",
  SameOrigin: "sameOrigin",
  ThirdParty: "thirdParty",
} as const;

export type FaviconMode = (typeof FaviconMode)[keyof typeof FaviconMode];

export const FAVICON_MODE_OPTIONS: ReadonlyArray<{ value: FaviconMode; label: string }> = [
  { value: FaviconMode.Off, label: "完全关闭" },
  { value: FaviconMode.SameOrigin, label: "仅同源（推荐）" },
  { value: FaviconMode.ThirdParty, label: "同源 + 第三方回退" },
];

export interface Settings {
  language: LanguagePreference;
  vaultTimeout: VaultTimeout;
  vaultTimeoutAction: VaultTimeoutAction;
  theme: AppearanceTheme;
  faviconMode: FaviconMode;
}

export const DEFAULT_SETTINGS: Settings = {
  language: "system",
  vaultTimeout: 15,
  vaultTimeoutAction: VaultTimeoutAction.Lock,
  theme: AppearanceTheme.System,
  faviconMode: FaviconMode.SameOrigin,
};

/** popup 下拉框可选项。 */
export const VAULT_TIMEOUT_OPTIONS: ReadonlyArray<{ value: VaultTimeout; label: string }> = [
  { value: VaultTimeoutType.Immediately, label: "立即（关闭弹窗即锁定）" },
  { value: 1, label: "1 分钟" },
  { value: 5, label: "5 分钟" },
  { value: 15, label: "15 分钟" },
  { value: 30, label: "30 分钟" },
  { value: 60, label: "1 小时" },
  { value: 240, label: "4 小时" },
  { value: VaultTimeoutType.OnIdle, label: "系统空闲时" },
  { value: VaultTimeoutType.OnRestart, label: "浏览器重启时" },
  { value: VaultTimeoutType.Never, label: "永不" },
];

export function isTimeoutMinutes(timeout: VaultTimeout): timeout is number {
  return typeof timeout === "number";
}

/**
 * 判断按"无操作时长"是否该锁定。
 *
 * 只处理分钟数这一种；`immediately` 由 popup 断开连接触发，`onIdle` 由 idle 事件
 * 触发，`onRestart` 靠 session 存储随浏览器退出自然清空，都不在这里判定。
 */
export function shouldTimeoutByInactivity(
  timeout: VaultTimeout,
  lastActivityAt: number | undefined,
  now: number,
): boolean {
  if (!isTimeoutMinutes(timeout)) {
    return false;
  }
  if (lastActivityAt == null) {
    // 已解锁却没有活动记录，说明状态不完整，保守起见判定为超时。
    return true;
  }
  return now - lastActivityAt >= timeout * 60_000;
}

export function normalizeSettings(raw: unknown): Settings {
  if (raw == null || typeof raw !== "object") {
    return { ...DEFAULT_SETTINGS };
  }

  const candidate = raw as Partial<Settings>;
  const timeout = candidate.vaultTimeout;
  const action = candidate.vaultTimeoutAction;

  return {
    language: normalizeLanguage(candidate.language),
    vaultTimeout: isValidTimeout(timeout) ? timeout : DEFAULT_SETTINGS.vaultTimeout,
    vaultTimeoutAction:
      action === VaultTimeoutAction.Clear || action === VaultTimeoutAction.Lock
        ? action
        : DEFAULT_SETTINGS.vaultTimeoutAction,
    theme:
      candidate.theme === AppearanceTheme.Light || candidate.theme === AppearanceTheme.Dark
        ? candidate.theme
        : DEFAULT_SETTINGS.theme,
    faviconMode:
      candidate.faviconMode === FaviconMode.Off ||
      candidate.faviconMode === FaviconMode.ThirdParty
        ? candidate.faviconMode
        : DEFAULT_SETTINGS.faviconMode,
  };
}

function isValidTimeout(value: unknown): value is VaultTimeout {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 && value <= 60 * 24 * 7;
  }
  return Object.values(VaultTimeoutType).includes(value as VaultTimeoutType);
}
