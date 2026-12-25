import { t } from "@/popup/lib/i18n.svelte";
import { mount } from "svelte";

import App from "./App.svelte";
import { refreshLanguage } from "./lib/i18n.svelte";
import "./app.css";

const target = document.getElementById("app");
if (target == null) {
  throw new Error(t("popup 挂载点 #app 不存在"));
}

await refreshLanguage();
export default mount(App, { target });
