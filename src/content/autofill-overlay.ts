import { t, startLanguageSync } from "./i18n";
/**
 * 内联菜单浮层。
 *
 * 输入框聚焦时在字段旁显示 ⚡ 按钮，点击展开当前站点匹配的登录条目，
 * 点击条目即填充（复用背景页的填充链路）。
 *
 * 简化实现（非 Bitwarden 的 sandbox iframe 方案）：按钮与菜单是注入页面的
 * 普通 DOM，全内联样式（绕开页面 CSP 对 <style> 的限制）。菜单只显示
 * 名称与用户名，**绝不含密码**；填充由背景页完成。
 *
 * 与 save-detector 一样是常驻 content script（manifest 声明，document_start）。
 */

(() => {
  const FLAG = "__vwo_autofill_overlay__";
  const w = window as unknown as Record<string, boolean>;
  if (w[FLAG]) {
    return;
  }
  w[FLAG] = true;

  /**
   * 按钮尺寸下限与上限（px）。
   *
   * 参考 Bitwarden：按钮为正方形，高度 = 输入框高度的 53%~63%
   * （矮字段占比大、高字段占比小），位置在字段右内侧垂直居中。
   * 下限/上限防止过小的输入框导致按钮不可点、超大字段导致按钮失控。
   */
  const MIN_BUTTON_SIZE = 18;
  const MAX_BUTTON_SIZE = 48;

  interface ActiveMenuState {
    el: HTMLElement;
    scrollContainer: HTMLElement;
    field: HTMLElement;
    rows: HTMLButtonElement[];
    activeIndex: number;
  }

  let activeButton: { el: HTMLElement; field: HTMLElement } | null = null;
  let activeMenu: ActiveMenuState | null = null;
  let menuOpen = false;
  const languageReady = startLanguageSync(() => {
    if (activeMenu?.el.isConnected) {
      const { field } = activeMenu;
      showButton(field);
      if (activeButton != null) {
        void openMenu(field, activeButton.el);
      }
    }
  });

  /** 聚焦字段是否可能承载登录凭据（用户名/密码/验证码）。 */
  function isLoginCandidate(target: EventTarget | null): target is HTMLInputElement {
    if (!(target instanceof HTMLInputElement)) {
      return false;
    }
    const type = target.type.toLowerCase();
    if (type === "password") {
      return true;
    }
    if (!["text", "email", "tel", "number"].includes(type)) {
      return false;
    }
    const autoComplete = target.autocomplete?.toLowerCase() ?? "";
    if (autoComplete.includes("username") || autoComplete.includes("email") || autoComplete.includes("one-time-code")) {
      return true;
    }
    // 关键词兜底：name/id 含常见登录语义。
    const identity = `${target.id} ${target.name}`.toLowerCase();
    return /(user|login|email|account|member)/.test(identity);
  }

  function hideAll(): void {
    activeButton?.el.remove();
    activeButton = null;
    activeMenu?.el.remove();
    activeMenu = null;
    menuOpen = false;
  }

  /**
   * 在字段旁放置产品图标按钮（fixed 定位）。
   *
   * 尺寸参考 Bitwarden 的自适应逻辑：正方形，高度 = 字段高度的
   * 53%~63%（随字段高度分档），字段右内侧垂直居中。
   */
  function showButton(field: HTMLElement): void {
    hideAll();

    const rect = field.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }

    const fieldHeight = rect.height;
    // 与 Bitwarden 相同的分档偏移：按钮垂直居中于字段右段。
    const elementOffset =
      fieldHeight >= 50 ? fieldHeight * 0.47 : fieldHeight >= 35 ? fieldHeight * 0.42 : fieldHeight * 0.37;

    const rawSize = fieldHeight - elementOffset;
    const size = Math.round(Math.min(Math.max(rawSize, MIN_BUTTON_SIZE), MAX_BUTTON_SIZE));
    const top = Math.round(rect.top + elementOffset / 2);
    const left = Math.round(Math.max(rect.right - size - 4, 0));

    const button = document.createElement("div");
    button.setAttribute("data-vwo-overlay-btn", "true");
    const style = button.style;
    style.position = "fixed";
    style.zIndex = "2147483646";
    style.width = `${size}px`;
    style.height = `${size}px`;
    style.cursor = "pointer";
    style.boxShadow = "0 2px 10px rgba(0,0,0,.35)";
    style.borderRadius = `${Math.round(size * 0.25)}px`;
    style.userSelect = "none";
    style.left = `${left}px`;
    style.top = `${top}px`;

    // 产品图标（盾牌 + 钥匙孔），取自扩展资源。
    const icon = document.createElement("img");
    icon.src = chrome.runtime.getURL("images/icon38.png");
    icon.alt = "";
    icon.style.display = "block";
    icon.style.width = `${size}px`;
    icon.style.height = `${size}px`;
    icon.style.borderRadius = `${Math.round(size * 0.25)}px`;
    button.appendChild(icon);

    button.addEventListener("click", (event) => {
      event.stopPropagation();
      void openMenu(field, button);
    });
    button.addEventListener("mousedown", (event) => event.stopPropagation());

    document.documentElement.appendChild(button);
    activeButton = { el: button, field };
  }

  /** 菜单外壳：定位与配色。匹配列表和锁定提示共用，避免两处样式各自漂移。 */
  function createMenuShell(anchor: HTMLElement): HTMLElement {
    const menu = document.createElement("div");
    menu.setAttribute("data-vwo-overlay-menu", "true");
    const style = menu.style;
    style.position = "fixed";
    style.zIndex = "2147483647";
    style.display = "flex";
    style.flexDirection = "column";
    style.minWidth = "220px";
    style.maxWidth = "280px";
    style.maxHeight = "260px";
    style.overflowY = "auto";
    style.overflowX = "hidden";
    style.overscrollBehavior = "contain";
    style.background = "#0f172a";
    style.borderRadius = "8px";
    style.boxShadow = "0 8px 24px rgba(0,0,0,.35)";
    style.padding = "4px";
    style.boxSizing = "border-box";
    style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

    const anchorRect = anchor.getBoundingClientRect();
    const spaceBelow = window.innerHeight - anchorRect.bottom;
    const spaceAbove = anchorRect.top;
    const left = Math.min(
      Math.max(anchorRect.left - 180, 4),
      Math.max(window.innerWidth - 284, 4),
    );
    style.left = `${left}px`;
    if (spaceBelow >= 280 || spaceBelow >= spaceAbove) {
      style.top = `${anchorRect.bottom + 4}px`;
      style.maxHeight = `${Math.min(260, Math.max(spaceBelow - 8, 120))}px`;
    } else {
      style.bottom = `${window.innerHeight - anchorRect.top + 4}px`;
      style.maxHeight = `${Math.min(260, Math.max(spaceAbove - 8, 120))}px`;
    }

    return menu;
  }

  /** 确保键盘导航选中的行滚动到可视区域内（仅滚动菜单列表本身，避免触发页面滚动）。 */
  function ensureRowVisible(container: HTMLElement, row: HTMLElement): void {
    const rowTop = row.offsetTop;
    const rowBottom = rowTop + row.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;
    if (rowTop < viewTop) {
      container.scrollTop = rowTop;
    } else if (rowBottom > viewBottom) {
      container.scrollTop = rowBottom - container.clientHeight;
    }
  }

  function setActiveRow(index: number, focusAndScroll: boolean): void {
    if (activeMenu == null || activeMenu.rows.length === 0) {
      return;
    }
    const { rows, scrollContainer } = activeMenu;
    const prev = activeMenu.activeIndex;
    if (prev >= 0 && prev < rows.length && prev !== index) {
      rows[prev]!.style.background = "transparent";
    }
    if (index < 0 || index >= rows.length) {
      activeMenu.activeIndex = -1;
      return;
    }
    activeMenu.activeIndex = index;
    const row = rows[index]!;
    row.style.background = "#1e293b";
    if (focusAndScroll) {
      row.focus({ preventScroll: true });
      ensureRowVisible(scrollContainer, row);
    }
  }

  function createMenuRow(padding: string, rowIndex: number): HTMLButtonElement {
    const row = document.createElement("button");
    row.type = "button";
    const style = row.style;
    style.display = "flex";
    style.alignItems = "center";
    style.gap = "8px";
    style.width = "100%";
    style.margin = "0";
    style.padding = padding;
    style.border = "none";
    style.borderRadius = "6px";
    style.background = "transparent";
    style.color = "#f1f5f9";
    style.fontSize = "12px";
    style.fontFamily = "inherit";
    style.cursor = "pointer";
    style.textAlign = "left";
    style.outline = "none";
    style.boxSizing = "border-box";

    row.addEventListener("mouseenter", () => {
      setActiveRow(rowIndex, false);
    });
    row.addEventListener("mouseleave", () => {
      if (document.activeElement !== row && activeMenu?.activeIndex === rowIndex) {
        setActiveRow(-1, false);
      }
    });
    row.addEventListener("focus", () => {
      setActiveRow(rowIndex, false);
    });
    return row;
  }

  /**
   * 锁定态菜单。
   *
   * 从前这里是直接 hideAll()——按钮画在页面上，点开却什么都不发生，
   * 用户没法分辨"库锁着"和"插件坏了"。现在给出解锁入口。
   *
   * 点击只负责打开解锁界面，**不记录待填充意图**：浮层的价值是让用户从多个
   * 匹配条目里点选哪一条，解锁后替他自动挑一个恰好抹掉了这个价值。
   */
  function showLockedMenu(field: HTMLElement, anchor: HTMLElement): void {
    anchor.style.transform = "rotate(45deg)";
    menuOpen = true;

    const menu = createMenuShell(anchor);
    const row = createMenuRow("9px 8px", 0);

    const glyph = document.createElement("span");
    glyph.textContent = "🔒";
    glyph.style.flex = "none";
    glyph.style.fontSize = "14px";

    const text = document.createElement("span");
    text.style.flex = "1";
    text.style.minWidth = "0";
    const line1 = document.createElement("span");
    line1.textContent = t("密码库已锁定");
    line1.style.display = "block";
    const line2 = document.createElement("span");
    line2.textContent = t("点击解锁");
    line2.style.display = "block";
    line2.style.fontSize = "10px";
    line2.style.color = "#94a3b8";
    text.appendChild(line1);
    text.appendChild(line2);

    row.appendChild(glyph);
    row.appendChild(text);
    row.addEventListener("click", () => {
      void chrome.runtime.sendMessage({ command: "overlay:requestUnlock" });
      hideAll();
    });

    menu.appendChild(row);
    document.documentElement.appendChild(menu);
    activeMenu = { el: menu, scrollContainer: menu, field, rows: [row], activeIndex: -1 };
  }

  async function openMenu(field: HTMLElement, anchor: HTMLElement): Promise<void> {
    await languageReady;
    if (menuOpen) {
      hideAll();
      return;
    }

    let items: { cipherId: string; name: string; username?: string }[] = [];
    let locked = false;
    try {
      const response = await chrome.runtime.sendMessage({
        command: "overlay:getMatches",
        payload: { url: window.location.href },
      });
      items = response?.items ?? [];
      locked = response?.locked === true;
    } catch {
      // 背景页不可达（SW 休眠）：按钮已点击，直接静默失败。
      // locked 保持 false，按"没有匹配"处理——这是既有的容错行为。
    }

    if (locked) {
      showLockedMenu(field, anchor);
      return;
    }

    if (items.length === 0) {
      hideAll();
      return;
    }

    // 按钮切换为展开态。
    anchor.style.transform = "rotate(45deg)";
    menuOpen = true;

    const menu = createMenuShell(anchor);
    menu.style.overflow = "hidden";

    const title = document.createElement("div");
    title.textContent = t("自动填充");
    title.style.flex = "none";
    title.style.fontSize = "10px";
    title.style.color = "#94a3b8";
    title.style.padding = "4px 8px 6px";
    title.style.fontWeight = "600";
    menu.appendChild(title);

    const list = document.createElement("div");
    list.setAttribute("data-vwo-overlay-list", "true");
    list.style.position = "relative";
    list.style.flex = "1";
    list.style.minHeight = "0";
    list.style.overflowY = "auto";
    list.style.overflowX = "hidden";
    list.style.overscrollBehavior = "contain";
    list.style.scrollbarWidth = "thin";
    list.style.scrollbarColor = "#334155 transparent";

    const rows: HTMLButtonElement[] = [];
    for (const [index, item] of items.entries()) {
      const row = createMenuRow("7px 8px", index);

      const dot = document.createElement("span");
      dot.textContent = (item.name.trim()[0] ?? "?").toUpperCase();
      dot.style.flex = "none";
      dot.style.width = "22px";
      dot.style.height = "22px";
      dot.style.display = "grid";
      dot.style.placeItems = "center";
      dot.style.borderRadius = "50%";
      dot.style.background = "#1e293b";
      dot.style.color = "#94a3b8";
      dot.style.fontSize = "11px";
      dot.style.fontWeight = "600";

      const text = document.createElement("span");
      text.style.flex = "1";
      text.style.minWidth = "0";
      text.style.overflow = "hidden";
      text.style.textOverflow = "ellipsis";
      text.style.whiteSpace = "nowrap";
      const name = document.createElement("span");
      name.textContent = item.name;
      name.style.display = "block";
      text.appendChild(name);
      if (item.username != null && item.username !== "") {
        const username = document.createElement("span");
        username.textContent = item.username;
        username.style.display = "block";
        username.style.fontSize = "10px";
        username.style.color = "#94a3b8";
        text.appendChild(username);
      }

      row.appendChild(dot);
      row.appendChild(text);
      row.addEventListener("click", () => {
        void chrome.runtime.sendMessage({
          command: "autofill:fillActiveTab",
          payload: { cipherId: item.cipherId },
        });
        hideAll();
      });
      list.appendChild(row);
      rows.push(row);
    }
    menu.appendChild(list);

    const footer = document.createElement("div");
    footer.textContent = t("由扩展自动填充");
    footer.style.flex = "none";
    footer.style.fontSize = "10px";
    footer.style.color = "#475569";
    footer.style.padding = "6px 8px 2px";
    menu.appendChild(footer);

    document.documentElement.appendChild(menu);
    activeMenu = { el: menu, scrollContainer: list, field, rows, activeIndex: -1 };
  }

  // --- 事件 ---------------------------------------------------------------

  document.addEventListener(
    "focusin",
    (event) => {
      const target = event.target as HTMLElement | null;
      // 浮层自身内部的焦点变化（点击菜单项时 <button> 会获得焦点）不触发关闭——
      // 否则菜单在 click 派发前就被移除，填充消息永远发不出去。
      if (target?.closest?.("[data-vwo-overlay-btn], [data-vwo-overlay-menu]") != null) {
        return;
      }
      if (isLoginCandidate(target)) {
        showButton(target);
      } else {
        hideAll();
      }
    },
    true,
  );

  // 点击浮层之外关闭（捕获阶段，先于页面脚本处理）。
  document.addEventListener(
    "mousedown",
    (event) => {
      const target = event.target as HTMLElement | null;
      if (target == null) {
        return;
      }
      const inOverlay =
        target.closest?.("[data-vwo-overlay-btn]") != null ||
        target.closest?.("[data-vwo-overlay-menu]") != null;
      if (!inOverlay) {
        hideAll();
      }
    },
    true,
  );

  // 页面滚动时收起浮层（fixed 定位否则会漂离输入框）；
  // 浮层自身内部列表滚动除外——否则多条目场景无法上下滚动选择。
  window.addEventListener(
    "scroll",
    (event) => {
      const target = event.target;
      if (activeMenu != null && target instanceof Node && activeMenu.el.contains(target)) {
        return;
      }
      hideAll();
    },
    true,
  );
  window.addEventListener("resize", hideAll);
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") {
        hideAll();
        return;
      }
      if (!menuOpen || activeMenu == null || activeMenu.rows.length === 0) {
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        const next =
          activeMenu.activeIndex < activeMenu.rows.length - 1 ? activeMenu.activeIndex + 1 : 0;
        setActiveRow(next, true);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        const prev =
          activeMenu.activeIndex > 0 ? activeMenu.activeIndex - 1 : activeMenu.rows.length - 1;
        setActiveRow(prev, true);
      }
    },
    true,
  );
})();

export {};
