import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const require = createRequire(import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ["--no-sandbox"],
});
const findings = [];
try {
  for (const width of [1280, 390]) {
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        reducedMotion: "reduce",
      });
      await page.addInitScript(
        (value) => localStorage.setItem("ts.theme", value),
        theme,
      );
      await page.route("https://tile.openstreetmap.org/**", (route) =>
        route.abort(),
      );
      await page.goto(pathToFileURL(resolve("dist/TripSplit.html")).href);
      await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
      async function audit(label) {
        const failures = await page.evaluate(async () =>
          (
            await window.axe.run({
              runOnly: {
                type: "tag",
                values: [
                  "wcag2a",
                  "wcag2aa",
                  "wcag21a",
                  "wcag21aa",
                  "wcag22aa",
                  "best-practice",
                ],
              },
            })
          ).violations.map((v) => ({
            rule: v.id,
            elements: v.nodes.map((n) => n.target),
          })),
        );
        if (failures.length) findings.push({ label, width, theme, failures });
      }
      await page.getByRole("heading", { name: /Planned together/ }).waitFor();
      await audit("Landing");
      await page.getByRole("button", { name: "Launch Demo Trip" }).click();
      for (const name of [
        "Overview",
        "Expenses",
        "Itinerary",
        "Members",
        "Balances",
        "Settlement",
        "Settings",
        "Simulator",
        "Analytics",
      ]) {
        const link =
          width === 390
            ? page.getByRole("link", { name, exact: true })
            : page.locator(".rail").getByRole("button", { name, exact: true });
        await link.click();
        await audit(name);
      }
      await page.close();
      console.log("Checked", width, "px in", theme, "mode");
    }
  }
  assert.deepEqual(findings, [], JSON.stringify(findings));
} finally {
  await browser.close();
}
