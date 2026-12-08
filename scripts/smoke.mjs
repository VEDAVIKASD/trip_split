import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
try {
  for (const [url, width] of [
    [process.env.TEST_URL || "http://127.0.0.1:3002", 1280],
    [pathToFileURL(resolve("dist/TripSplit.html")).href, 390],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } }),
      errors = [];
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
    const btn = (name) => page.getByRole("button", { name, exact: true }),
      link = (name) =>
        width > 850
          ? page
              .locator(".rail")
              .getByRole("button", { name: new RegExp(name + "$") })
          : page.getByRole("link", { name, exact: true }),
      label = (s) => page.getByLabel(s, { exact: true }),
      dialog = page.getByRole("dialog");
    await page.goto(url);
    await page.getByRole("heading", { name: /Planned together/ }).waitFor();
    await page.waitForTimeout(500);
    await page.keyboard.press("Tab");
    assert.equal(
      await page.evaluate(() => document.activeElement?.textContent?.trim()),
      "Skip to main content",
    );
    await page.keyboard.press("Enter");
    assert.equal(
      await page.evaluate(() => document.activeElement?.id),
      "main-content",
    );
    if (width === 1280) {
      await page.screenshot({ path: "docs/landing.png" });
      await btn("How it works").click();
      await page.getByRole("heading", { name: /Every stop/ }).waitFor();
      await btn("Insert Ajmer").click();
      await btn("Remove Ajmer").waitFor();
    }
    await btn("Launch Demo Trip").click();
    await page.getByRole("heading", { name: "Trip overview" }).waitFor();
    for (const tab of [
      "Members",
      "Expenses",
      "Balances",
      "Analytics",
      "Settlement",
      "Settings",
      "Itinerary",
    ]) {
      await link(tab).click();
      await page
        .locator(
          width > 850
            ? ".rail button[aria-current=page]"
            : "nav a[aria-current=page]",
        )
        .filter({ hasText: tab })
        .waitFor();
    }
    if (width === 1280) await page.screenshot({ path: "docs/itinerary.png" });
    await btn("Insert stop here").nth(1).click();
    await label("Location name").fill("Kishangarh");
    await btn("Save changes").click();
    await btn("3. Kishangarh").waitFor();
    await page.reload();
    await btn("3. Kishangarh").waitFor();
    await link("Expenses").click();
    await btn("Add expense").focus();
    await page.keyboard.press("Enter");
    await page.getByRole("dialog", { name: "Add expense" }).waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      await btn("Add expense").evaluate(
        (button) => document.activeElement === button,
      ),
      true,
    );
    await btn("Add expense").click();
    await label("Expense title").fill("Tea");
    await label("Amount (INR)").fill("1000");
    await btn("Multiple people").click();
    await label("Contribution 1").fill("700");
    await label("Contribution 2").fill("200");
    assert.equal(await btn("Save expense").isDisabled(), true);
    await label("Contribution 2").fill("300");
    const first = dialog.getByLabel("Karan", { exact: true });
    await first.uncheck();
    await first.check();
    if (width === 390)
      await page.screenshot({ path: "docs/mobile-expense.png" });
    await btn("Save expense").click();
    await page.getByText("Tea", { exact: true }).first().waitFor();
    await page.getByText("Allocation details", { exact: true }).first().click();
    await page
      .getByText("Why am I paying this?", { exact: true })
      .first()
      .click();
    await page.getByLabel("Statement traveller").first().waitFor();
    await link("Members").click();
    await page.getByLabel("Inspect expense").selectOption({ index: 1 });
    await link("Simulator").click();
    await page.getByLabel("New traveller").fill("Preview only");
    await btn("Add simulated traveller").click();
    await page
      .getByRole("cell", { name: "Preview only · consumed" })
      .or(page.getByRole("rowheader", { name: "Preview only · consumed" }))
      .waitFor();
    await link("Balances").click();
    assert.equal(
      await page.getByText("Preview only", { exact: true }).count(),
      0,
    );
    await page.getByRole("table").waitFor();
    await link("Members").click();
    await btn("Add member").click();
    await label("Display name").fill("Sam");
    await btn("Save changes").click();
    await page.getByText("Sam", { exact: true }).first().waitFor();
    await label("Local test identity").selectOption({ label: "Sam · member" });
    assert.equal(await btn("Add member").count(), 0);
    await label("Local test identity").selectOption({ label: "Aman · admin" });
    await link("Settings").click();
    await btn("Close trip").click();
    await btn("Confirm closure").click();
    await btn("Reopen trip").waitFor();
    await link("Expenses").click();
    assert.equal(await btn("Add expense").count(), 0);
    await link("Settlement").click();
    await btn("Mark as paid").first().click();
    await label("Amount received").fill("1.23");
    await btn("Confirm paid").click();
    await dialog.waitFor({ state: "hidden" });
    await link("Settings").click();
    await btn("Reopen trip").click();
    await btn("Close trip").waitFor();
    await btn("← My trips").click();
    await btn("Create trip").click();
    for (const [k, v] of Object.entries({
      "Trip name": "Coastal weekend",
      Origin: "Patna",
      Destination: "Puri",
      "Start date": "2027-01-01",
      "End date": "2027-01-03",
      "Administrator name": "Veda",
    }))
      await label(k).fill(v);
    await btn("Create trip").click();
    await page.getByRole("heading", { name: "Coastal weekend" }).waitFor();
    await page.getByRole("button", { name: "Close dialog" }).click();
    await link("Members").click();
    const code = await page.locator(".code").textContent();
    await btn("← My trips").click();
    await btn("Join trip").click();
    await label("Invite code").fill(code);
    await label("Your display name").fill("Guest");
    await btn("Join trip").click();
    await page.getByRole("heading", { name: "Trip overview" }).waitFor();
    assert.match(
      await label("Local test identity").locator("option:checked").innerText(),
      /Guest/,
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.deepEqual(errors, []);
    console.log("Passed workflows at " + width + " px");
    await page.close();
  }
} finally {
  await browser.close();
}
