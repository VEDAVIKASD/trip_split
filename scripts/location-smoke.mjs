import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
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
  const page = await browser.newPage({
    viewport: { width: 1280, height: 850 },
  });
  const coordinate = {
    Delhi: [77.2, 28.6],
    Jaipur: [75.8, 26.9],
    Ajmer: [74.6, 26.4],
  };
  if (!process.env.TEST_URL)
    await page.route("https://photon.komoot.io/**", (r) => {
      const q = new URL(r.request().url()).searchParams.get("q");
      return q === "Offline"
        ? r.abort()
        : r.fulfill({
            json: {
              features: coordinate[q]
                ? [
                    {
                      geometry: { coordinates: coordinate[q] },
                      properties: { name: q, country: "India" },
                    },
                  ]
                : [],
            },
          });
    });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(
    process.env.TEST_URL || pathToFileURL(resolve("dist/TripSplit.html")).href,
  );
  await button("Create New Trip").click();
  async function place(label, name) {
    await page.getByRole("combobox", { name: label, exact: true }).fill(name);
    await page
      .getByRole("option", { name: new RegExp(name + ".*India") })
      .first()
      .click();
  }
  await place("Origin", "Delhi");
  await place("Destination", "Jaipur");
  for (const [n, v] of Object.entries({
    "Trip name": "Mapped QA " + Date.now(),
    "Start date": "2027-04-01",
    "End date": "2027-04-07",
    "Administrator name": "QA owner",
  }))
    await page.getByLabel(n, { exact: true }).fill(v);
  await page
    .getByLabel("Origin → Travel mode → Destination")
    .selectOption("Train");
  await button("Create trip").click();
  await page
    .locator(".rail")
    .getByRole("button", { name: /Itinerary$/ })
    .click();
  await page.locator(".leaflet-marker-icon").nth(1).waitFor();
  assert.equal(
    await page.getByLabel("Travel mode: Delhi to Jaipur").inputValue(),
    "Train",
  );
  await button("Insert stop here").click();
  await place("Location name", "Ajmer");
  await page.getByLabel("Delhi → New stop").selectOption("Bus");
  await page.getByLabel("New stop → Jaipur").selectOption("Walking");
  await button("Save changes").click();
  await page.locator(".leaflet-marker-icon").nth(2).waitFor();
  await page.reload();
  await page.locator(".leaflet-marker-icon").nth(2).waitFor();
  assert.equal(
    await page.getByLabel("Travel mode: Delhi to Ajmer").inputValue(),
    "Bus",
  );
  assert.equal(
    await page.getByLabel("Travel mode: Ajmer to Jaipur").inputValue(),
    "Walking",
  );
  console.log(
    "Mapped creation, insertion, three markers, independent legs and reload passed.",
  );
  if (!process.env.TEST_URL) {
    await button("Edit stop").nth(1).click();
    await page
      .getByRole("combobox", { name: "Location name", exact: true })
      .fill("Offline");
    await page.getByText(/Search unavailable/).waitFor();
    await button("Select on Map").click();
    await page.getByLabel("Latitude", { exact: true }).fill("26");
    await page.getByLabel("Longitude", { exact: true }).fill("74");
    await button("Confirm location").click();
    await page.getByText(/26.0000, 74.0000/).waitFor();
    await button("Save changes").click();
    await button("2. Offline").waitFor();
    console.log("Search failure and manual-point fallback passed.");
  }
} finally {
  await browser.close();
}
