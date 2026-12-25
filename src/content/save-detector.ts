import { t, startLanguageSync } from "./i18n";
/**
 * 保存/更新凭据提示条。
 *
 * 常驻 content script：监听表单提交与密码输入，发现「用户名 + 密码」后**上报**给
 * 背景页（save:report，不判定）——判定推迟到「页面导航完成」或「SPA 兜底
 * 定时器」（对齐 Bitwarden overlay-notifications），结果通过 save:decided
 * 推送回来，这里据此注入一个顶部横幅让用户决定。
 *
 * 安全要点：
 *   - 提示条**绝不显示密码**，只显示用户名与站点名
 *   - 密码不落任何页面存储（交给背景页内存暂存），上报后即不再持有
 *   - 用户点「忽略」后，同一站点同一用户名在本会话内不再打扰
 *
 * 样式全部用 `element.style` 内联赋值——注入的 `<style>` 标签受页面 CSP 的
 * `style-src` 约束，而 style 属性的动态赋值不受限制。
 */

(() => {
  const FLAG = "__vwo_save_detector__";
  const w = window as unknown as Record<string, boolean>;
  if (w[FLAG]) {
    return;
  }
  w[FLAG] = true;

  /** 一次提交后 5 秒内的重复事件不再触发，避免双提交与快速重试的连击。 */
  const MIN_INTERVAL_MS = 5_000;
  let lastTriggerAt = 0;

  /** 「忽略」记忆：同站点同用户名在本次会话内不再提示。 */
  const DECLINED_PREFIX = "vwo:declined:";

  /** 提示条实例，同时只存在一个。 */
  let activeBar: { element: HTMLElement; dismiss: () => void; refresh: () => void } | null = null;
  const languageReady = startLanguageSync(() => activeBar?.refresh());

  function saveUrl(): string {
    return window.location.origin + window.location.pathname;
  }

  function hostname(): string {
    return window.location.hostname.replace(/^www\./, "");
  }

  /** 从表单里收集用户名与密码。密码框必须有值；用户名取密码框之前最近的文本输入框。 */
  function collectFromForm(form: HTMLFormElement): { username: string; password: string } {
    const passwordInputs = Array.from(
      form.querySelectorAll<HTMLInputElement>('input[type="password"]'),
    ).filter((input) => input.value !== "");

    const passwordInput = passwordInputs[0];
    if (passwordInput == null) {
      return { username: "", password: "" };
    }

    const candidates = Array.from(form.querySelectorAll<HTMLInputElement>("input"));
    let username = "";
    for (const input of candidates) {
      if (input === passwordInput) {
        break;
      }
      if (
        (input.type === "text" || input.type === "email" || input.type === "tel") &&
        input.value !== ""
      ) {
        username = input.value;
      }
    }

    return { username, password: passwordInput.value };
  }

  /** SPA 提交不走表单，靠密码框的值变化兜底。 */
  function collectFromDocument(): { username: string; password: string } {
    const passwordInputs = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[type="password"]'),
    ).filter((input) => input.value !== "");

    const passwordInput = passwordInputs[0];
    if (passwordInput == null) {
      return { username: "", password: "" };
    }

    // 就近向前找：当前密码框之前的最后一个有值的文本/邮箱框。
    const all = Array.from(document.querySelectorAll<HTMLInputElement>("input"));
    const passwordIndex = all.indexOf(passwordInput);
    let username = "";
    for (let i = passwordIndex - 1; i >= 0; i--) {
      const input = all[i]!;
      if (input.type === "password" || input.type === "search") {
        continue;
      }
      if (
        (input.type === "text" || input.type === "email" || input.type === "tel") &&
        input.value !== ""
      ) {
        username = input.value;
        break;
      }
    }

    return { username, password: passwordInput.value };
  }

  /** 上报表单凭据给背景页（不判定；判定由导航/兜底定时器触发）。 */
  function reportCredentials(url: string, username: string, password: string): void {
    void chrome.runtime.sendMessage({
      command: "save:report",
      payload: { url, username, password },
    });
  }

  /** 背景页判定完成推送：显示提示条（密码此刻才回到 content，用完即弃）。 */
  async function handleDecided(
    message: {
      command: string;
      payload?: {
        action: "save" | "update";
        cipherId?: string;
        url: string;
        username: string;
        password: string;
      };
    },
    sender: chrome.runtime.MessageSender,
  ): Promise<void> {
    // 只信背景页的推送，防页面脚本伪造消息刷提示条。
    if (message?.command !== "save:decided" || sender.id !== chrome.runtime.id) {
      return;
    }
    await languageReady;
    const payload = message.payload;
    if (payload == null || activeBar != null) {
      return;
    }
    const { action, cipherId, url, username, password } = payload;

    lastTriggerAt = Date.now();
    showBar({
      username,
      siteName: hostname(),
      mode: action,
      cipherId,
      onSave: async (mode) => {
        const result = await chrome.runtime.sendMessage({
          command: "save:commit",
          payload: { mode, url, username, password, cipherId },
        });
        return result?.ok === true;
      },
      onDecline: () => {
        sessionStorage.setItem(`${DECLINED_PREFIX}${hostname()}:${username}`, "1");
      },
    });
  }

  /** 发现「用户名 + 密码」：先查守卫，再上报背景页。 */
  function maybePrompt(form?: HTMLFormElement): void {
    if (activeBar != null || Date.now() - lastTriggerAt < MIN_INTERVAL_MS) {
      return;
    }

    const { username, password } =
      form != null ? collectFromForm(form) : collectFromDocument();

    if (username === "" || password === "") {
      return;
    }

    const url = saveUrl();
    const declineKey = `${DECLINED_PREFIX}${hostname()}:${username}`;
    if (sessionStorage.getItem(declineKey) != null) {
      return;
    }

    reportCredentials(url, username, password);
    // 上报即防抖：5 秒内不再重复上报（change 与 click 兜底可能先后触发）。
    lastTriggerAt = Date.now();
  }

  // --- 事件监听 -------------------------------------------------------------

  document.addEventListener(
    "submit",
    (event) => {
      const form = event.target instanceof HTMLFormElement ? event.target : undefined;
      maybePrompt(form);
    },
    true,
  );

  // SPA 登录不触发 submit 时，密码输入完成（失焦）也能兜底触发。
  document.addEventListener(
    "change",
    (event) => {
      const target = event.target as HTMLInputElement | null;
      if (target == null || target.type !== "password" || target.value === "") {
        return;
      }

      // 扩展自动填充派发的事件：消费标记后跳过，
      // 否则填充完还没登录就会误报「更新密码」。
      if (target.hasAttribute("data-vwo-autofilled")) {
        target.removeAttribute("data-vwo-autofilled");
        return;
      }

      maybePrompt();
    },
    true,
  );

  // SPA 兜底：无 submit 事件、change 未派发（原生自动填充不派发 change、
  // 页面 preventDefault mousedown 不失焦）时，点击提交类控件也能触发——
  // 但只响应提交控件与提示条之外的点击，避免任意点击误报。
  document.addEventListener(
    "click",
    (event) => {
      const target = event.target as HTMLElement | null;
      if (target == null) {
        return;
      }
      if (target.closest?.("[data-vwo-save-bar]") != null) {
        return;
      }
      if (
        target.closest?.(
          'button, input[type="submit"], input[type="button"], [role="button"]',
        ) == null
      ) {
        return;
      }
      maybePrompt();
    },
    true,
  );

  // 背景页判定完成后推送提示条（导航后的新页面也能收到）。
  chrome.runtime.onMessage.addListener((message, sender) => {
    void handleDecided(message, sender);
    return false;
  });

  // --- 提示条 UI ------------------------------------------------------------

  interface BarOptions {
    username: string;
    siteName: string;
    mode: "save" | "update";
    cipherId?: string;
    onSave: (mode: "save" | "update") => Promise<boolean>;
    onDecline: () => void;
  }

  function showBar(options: BarOptions): void {
    const bar = document.createElement("div");
    bar.setAttribute("data-vwo-save-bar", "true");

    const style = bar.style;
    style.position = "fixed";
    style.top = "12px";
    style.left = "50%";
    style.transform = "translateX(-50%)";
    style.zIndex = "2147483647";
    style.maxWidth = "420px";
    style.width = "calc(100% - 32px)";
    style.background = "#0f172a";
    style.color = "#f1f5f9";
    style.borderRadius = "10px";
    style.boxShadow = "0 8px 24px rgba(0,0,0,.35)";
    style.padding = "12px 14px";
    style.fontFamily =
      '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif';
    style.fontSize = "13px";
    style.lineHeight = "1.5";
    style.boxSizing = "border-box";

    const title = document.createElement("div");
    title.style.fontWeight = "600";
    title.style.marginBottom = "2px";

    const sub = document.createElement("div");
    sub.style.color = "#94a3b8";
    sub.style.fontSize = "12px";
    sub.style.marginBottom = "10px";

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "8px";

    const saveButton = document.createElement("button");
    saveButton.style.flex = "1";
    saveButton.style.padding = "7px 0";
    saveButton.style.border = "none";
    saveButton.style.borderRadius = "6px";
    saveButton.style.background = "#2563eb";
    saveButton.style.color = "#ffffff";
    saveButton.style.fontSize = "13px";
    saveButton.style.fontWeight = "600";
    saveButton.style.cursor = "pointer";
    saveButton.style.fontFamily = "inherit";

    const declineButton = document.createElement("button");
    declineButton.style.padding = "7px 14px";
    declineButton.style.border = "1px solid #334155";
    declineButton.style.borderRadius = "6px";
    declineButton.style.background = "transparent";
    declineButton.style.color = "#94a3b8";
    declineButton.style.fontSize = "13px";
    declineButton.style.cursor = "pointer";
    declineButton.style.fontFamily = "inherit";

    actions.appendChild(saveButton);
    actions.appendChild(declineButton);
    bar.appendChild(title);
    bar.appendChild(sub);
    bar.appendChild(actions);

    let status: "ready" | "saving" | "saved" | "failed" = "ready";
    const refresh = () => {
      title.textContent = status === "saved" ? t("已保存 ✓") :
        options.mode === "update" ? t("更新 {0} 的密码？", [options.siteName]) : t("将密码保存到 {0}？", [options.siteName]);
      sub.textContent = status === "saved" ? t("可在插件的密码库中查看") :
        status === "failed" ? t("保存失败，请稍后重试") :
        options.mode === "update" ? t("账号：{0}", [options.username]) : t("用户名：{0}", [options.username]);
      saveButton.textContent = status === "saving" ? t("保存中…") :
        options.mode === "update" ? t("更新密码") : t("保存密码");
      declineButton.textContent = t("忽略");
    };
    refresh();
    const dismiss = () => {
      bar.remove();
      if (activeBar?.element === bar) activeBar = null;
    };

    saveButton.addEventListener("click", async () => {
      saveButton.disabled = true;
      status = "saving";
      refresh();
      const ok = await options.onSave(options.mode);
      if (ok) {
        status = "saved";
        actions.remove();
        setTimeout(dismiss, 1400);
      } else {
        saveButton.disabled = false;
        status = "failed";
        sub.style.color = "#f87171";
      }
      refresh();
    });

    declineButton.addEventListener("click", () => {
      options.onDecline();
      dismiss();
    });

    document.documentElement.appendChild(bar);
    activeBar = { element: bar, dismiss, refresh };
  }
})();
