// This opt-in test creates a QA trip and two real anonymous accounts.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const url = process.env.TEST_URL;
if (!url) throw Error("Set TEST_URL to the hosted shared workspace");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    ...(process.env.TEST_PROXY
      ? [
          "--proxy-server=" + process.env.TEST_PROXY,
          "--ignore-certificate-errors",
        ]
      : []),
  ],
});
try {
  const contexts = await Promise.all([
      browser.newContext(),
      browser.newContext(),
    ]),
    [a, b] = await Promise.all(contexts.map((c) => c.newPage()));
  const button = (p, name) => p.getByRole("button", { name, exact: true }),
    tab = (p, name) =>
      p.locator(".rail").getByRole("button", { name: new RegExp(name + "$") });
  await Promise.all([a.goto(url), b.goto(url)]);
  await button(a, "Create New Trip").click();
  const name = "TripSplit QA " + new Date().toISOString();
  for (const [key, value] of Object.entries({
    "Trip name": name,
    Origin: "Delhi",
    Destination: "Jaipur",
    "Start date": "2026-12-08",
    "End date": "2026-12-12",
    "Administrator name": "QA owner",
  }))
    await a.getByLabel(key, { exact: true }).fill(value);
  await button(a, "Create trip").click();
  await a.getByRole("button", { name: "Close dialog" }).click();
  await tab(a, "Members").click();
  const code = await a.locator(".code").innerText();
  await button(b, "My trips").click();
  await button(b, "Join trip").click();
  await b.getByLabel("Invite code", { exact: true }).fill(code);
  await b.getByLabel("Your display name").fill("QA guest");
  await button(b, "Join trip").click();
  await tab(b, "Itinerary").click();
  // Wait for the owner to receive the membership revision before opening an edit.
  await a
    .getByText("QA guest", { exact: true })
    .first()
    .waitFor({ timeout: 45000 });
  await tab(a, "Itinerary").click();
  await button(a, "Add stop").click();
  await a.getByLabel("Location name").fill("Ajmer");
  await button(a, "Save changes").click();
  await button(b, "2. Ajmer").waitFor({ timeout: 45000 });
  await tab(b, "Expenses").click();
  await tab(a, "Expenses").click();
  await button(b, "Add expense").click();
  await b.getByLabel("Expense title").fill("QA dinner");
  await b.getByLabel("Amount (INR)").fill("1000");
  // Use a future instant so the minute-resolution form is after both join instants.
  await b.getByLabel(/Date and time/).fill("2099-01-01T12:00");
  await button(b, "Save expense").click();
  await a
    .getByText("QA dinner", { exact: true })
    .first()
    .waitFor({ timeout: 45000 });
  await tab(a, "Balances").click();
  assert.match(await a.locator("table").innerText(), /500\.00/);
  console.log(
    "Two independent accounts created, joined and observed route and expense updates.",
  );
} finally {
  await browser.close();
}
