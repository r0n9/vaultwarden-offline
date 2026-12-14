// @vitest-environment jsdom

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

interface MatchItem {
  cipherId: string;
  name: string;
  username?: string;
}

let mockItems: MatchItem[] = [];
let mockLocked = false;
let sentMessages: { command: string; payload?: unknown }[] = [];

function createLoginInput(): HTMLInputElement {
  const input = document.createElement("input");
  input.type = "text";
  input.name = "username";
  input.getBoundingClientRect = () =>
    ({
      left: 200,
      top: 100,
      right: 420,
      bottom: 136,
      width: 220,
      height: 36,
      x: 200,
      y: 100,
      toJSON: () => ({}),
    }) as DOMRect;
  document.body.appendChild(input);
  return input;
}

async function openCandidateMenu(items: MatchItem[]): Promise<{
  input: HTMLInputElement;
  menu: HTMLElement;
  list: HTMLElement;
}> {
  mockItems = items;
  mockLocked = false;

  const input = createLoginInput();
  input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));

  const button = document.querySelector<HTMLElement>("[data-vwo-overlay-btn]");
  expect(button).not.toBeNull();
  button!.getBoundingClientRect = () =>
    ({
      left: 394,
      top: 107,
      right: 416,
      bottom: 129,
      width: 22,
      height: 22,
      x: 394,
      y: 107,
      toJSON: () => ({}),
    }) as DOMRect;
  button!.click();

  await Promise.resolve();
  await Promise.resolve();

  const menu = document.querySelector<HTMLElement>("[data-vwo-overlay-menu]");
  const list = document.querySelector<HTMLElement>("[data-vwo-overlay-list]");
  expect(menu).not.toBeNull();
  expect(list).not.toBeNull();
  return { input, menu: menu!, list: list! };
}

beforeAll(async () => {
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: {
      getURL: (path: string) => `chrome-extension://test/${path}`,
      sendMessage: vi.fn(async (msg: { command: string; payload?: unknown }) => {
        sentMessages.push(msg);
        if (msg.command === "overlay:getMatches") {
          return { locked: mockLocked, items: mockItems };
        }
        return undefined;
      }),
    },
  };

  await import("./autofill-overlay");
});

afterAll(() => {
  delete (globalThis as { chrome?: unknown }).chrome;
});

beforeEach(() => {
  document.body.innerHTML = "";
  sentMessages = [];
  mockItems = [];
  mockLocked = false;
});

afterEach(() => {
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
});

describe("autofill-overlay 候选框滚动与选择", () => {
  const manyItems: MatchItem[] = Array.from({ length: 10 }, (_, i) => ({
    cipherId: `cipher-${i}`,
    name: `Example Account ${i}`,
    username: `user${i}@example.com`,
  }));

  it("多候选记录时渲染可滚动列表，且内部滚动不会关闭候选框", async () => {
    const { menu, list } = await openCandidateMenu(manyItems);

    expect(list.style.overflowY).toBe("auto");
    expect(list.style.overscrollBehavior).toBe("contain");
    expect(list.querySelectorAll("button")).toHaveLength(10);

    // 浏览器对元素内部滚动会在 window 捕获阶段触发 scroll 事件，不能误关闭菜单。
    list.scrollTop = 80;
    list.dispatchEvent(new Event("scroll", { bubbles: false }));
    expect(document.querySelector("[data-vwo-overlay-menu]")).toBe(menu);

    menu.dispatchEvent(new Event("scroll", { bubbles: false }));
    expect(document.querySelector("[data-vwo-overlay-menu]")).toBe(menu);
  });

  it("宿主页面或外部容器滚动时仍会收起浮层", async () => {
    const scroller = document.createElement("div");
    document.body.appendChild(scroller);

    await openCandidateMenu(manyItems);
    scroller.dispatchEvent(new Event("scroll", { bubbles: false }));
    expect(document.querySelector("[data-vwo-overlay-menu]")).toBeNull();
    expect(document.querySelector("[data-vwo-overlay-btn]")).toBeNull();

    await openCandidateMenu(manyItems);
    document.dispatchEvent(new Event("scroll", { bubbles: false }));
    expect(document.querySelector("[data-vwo-overlay-menu]")).toBeNull();

    await openCandidateMenu(manyItems);
    window.dispatchEvent(new Event("scroll"));
    expect(document.querySelector("[data-vwo-overlay-menu]")).toBeNull();
  });

  it("支持方向键上下切换候选项并同步滚动列表视口", async () => {
    const { list } = await openCandidateMenu(manyItems);
    const rows = Array.from(list.querySelectorAll<HTMLButtonElement>("button"));

    // 为 jsdom 注入几何尺寸，验证 ensureRowVisible 随键盘选择调整 scrollTop。
    Object.defineProperty(list, "clientHeight", { value: 120, configurable: true });
    rows.forEach((row, index) => {
      Object.defineProperty(row, "offsetTop", { value: index * 40, configurable: true });
      Object.defineProperty(row, "offsetHeight", { value: 40, configurable: true });
    });

    const down1 = new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true });
    document.dispatchEvent(down1);
    expect(down1.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(rows[0]);
    expect(list.scrollTop).toBe(0);

    // 连续向下移动到第 4 项（底部 160 > 视口 120），应向下滚动到 scrollTop = 40。
    for (let i = 0; i < 3; i++) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    }
    expect(document.activeElement).toBe(rows[3]);
    expect(list.scrollTop).toBe(40);
    expect(rows[3]!.style.background).not.toBe("transparent");
    expect(rows[0]!.style.background).toBe("transparent");

    // 向上回绕到最后一项（底部 400），应滚到底部 400 - 120 = 280。
    for (let i = 0; i < 4; i++) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
    }
    expect(document.activeElement).toBe(rows[9]);
    expect(list.scrollTop).toBe(280);

    // 菜单未因为上下键滚动而被关闭，点击选中最后一项可正常触发填充。
    rows[9]!.click();
    expect(sentMessages).toContainEqual({
      command: "autofill:fillActiveTab",
      payload: { cipherId: "cipher-9" },
    });
    expect(document.querySelector("[data-vwo-overlay-menu]")).toBeNull();
  });

  it("仅显示按钮而未展开菜单时，不拦截输入框的方向键", () => {
    const input = createLoginInput();
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(document.querySelector("[data-vwo-overlay-btn]")).not.toBeNull();
    expect(document.querySelector("[data-vwo-overlay-menu]")).toBeNull();

    const down = new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true });
    input.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(false);
  });
});
