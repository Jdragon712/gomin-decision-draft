import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../docs/screenshots"
);
mkdirSync(dir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--hide-scrollbars"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });

async function shot(name, url, extra) {
  await page.goto(url, { waitUntil: "networkidle0", timeout: 30000 });
  await new Promise((r) => setTimeout(r, 700));
  if (extra) await extra();
  const path = join(dir, name);
  await page.screenshot({ path, fullPage: true });
  console.log("saved", path);
}

await shot("01_landing.png", "http://127.0.0.1:3000/");
await shot("02_keys.png", "http://127.0.0.1:3000/?guide=keys");
await shot("03_write.png", "http://127.0.0.1:3000/?guide=write", async () => {
  const review = await page.$(".review-box");
  if (review) {
    await review.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await new Promise((r) => setTimeout(r, 250));
    await page.screenshot({ path: join(dir, "04_review.png"), fullPage: false });
    console.log("saved", join(dir, "04_review.png"));
  }
  const draft = await page.$(".draft-area");
  if (draft) {
    await draft.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await new Promise((r) => setTimeout(r, 250));
    await page.screenshot({ path: join(dir, "05_draft.png"), fullPage: false });
    console.log("saved", join(dir, "05_draft.png"));
  }
  const refs = await page.evaluateHandle(() =>
    [...document.querySelectorAll("h2")].find((h) =>
      h.textContent.includes("참고한 자료")
    )
  );
  if (refs && refs.asElement()) {
    await refs.asElement().evaluate((el) => el.scrollIntoView({ block: "start" }));
    await new Promise((r) => setTimeout(r, 250));
    await page.screenshot({ path: join(dir, "06_refs.png"), fullPage: false });
    console.log("saved", join(dir, "06_refs.png"));
  }
});

await browser.close();
