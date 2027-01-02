// Use the installed Playwright browser unless the local environment supplies an executable.
import { chromium, firefox, webkit } from "playwright";
export function launch() {
  const name = process.env.ERP_ENGINE || "chromium";
  const browser = { chromium, firefox, webkit }[name];
  if (!browser) throw new Error("Unknown test engine");
  return browser.launch({
    executablePath:
      name === "chromium"
        ? process.env.ERP_CHROMIUM_PATH
        : process.env.ERP_ENGINE_PATH,
  });
}
