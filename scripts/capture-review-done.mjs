import puppeteer from "puppeteer-core";
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const dest = join(
  process.env.HOME,
  "Desktop/AI 발표자료/고충민원 의결서 초안 생성기/01_화면캡처"
);
const docs = join(
  process.env.HOME,
  "Desktop/Hermes/X수익화/고충의결서-드래프트/docs/screenshots"
);
mkdirSync(dest, { recursive: true });
mkdirSync(docs, { recursive: true });

const browser = await puppeteer.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--hide-scrollbars"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });

function saveBoth(name) {
  const from = join(dest, name);
  copyFileSync(from, join(docs, name));
}

async function goto(url) {
  await page.goto(url, { waitUntil: "networkidle0", timeout: 30000 });
  await new Promise((r) => setTimeout(r, 800));
}

async function shotFull(name, url) {
  await goto(url);
  await page.screenshot({ path: join(dest, name), fullPage: true });
  saveBoth(name);
  console.log("saved", name);
}

async function shotEl(name, selector) {
  const el = await page.$(selector);
  if (!el) {
    console.log("missing", selector, name);
    return;
  }
  await el.evaluate((node) => node.scrollIntoView({ block: "start" }));
  await new Promise((r) => setTimeout(r, 280));
  await el.screenshot({ path: join(dest, name) });
  saveBoth(name);
  console.log("saved", name);
}

async function shotView(name, selector) {
  const el = await page.$(selector);
  if (el) {
    await el.evaluate((node) => node.scrollIntoView({ block: "start" }));
    await new Promise((r) => setTimeout(r, 280));
  }
  await page.screenshot({ path: join(dest, name), fullPage: false });
  saveBoth(name);
  console.log("saved", name);
}

await shotFull("01_landing.png", "http://127.0.0.1:3000/");
await shotFull("02_keys.png", "http://127.0.0.1:3000/?guide=keys");

await goto("http://127.0.0.1:3000/?guide=review");
await page.screenshot({
  path: join(dest, "04_내용검토_완료_전체.png"),
  fullPage: true,
});
saveBoth("04_내용검토_완료_전체.png");
console.log("saved 04_내용검토_완료_전체.png");

const cards = await page.$$("section.card");
if (cards[0]) {
  await cards[0].screenshot({ path: join(dest, "03_당사자.png") });
  saveBoth("03_당사자.png");
  console.log("saved 03_당사자.png");
}
await shotEl("03_작성_입력자료.png", ".source-stack");
await shotView("04_내용검토_완료.png", ".review-box");
await shotEl("04_내용검토_추천결과.png", ".review-box");

const refs = await page.evaluateHandle(() =>
  [...document.querySelectorAll("h2")].find((h) =>
    String(h.textContent || "").includes("참고한 자료")
  )
);
if (refs && refs.asElement()) {
  const card = await page.evaluateHandle((h) => h.closest("section"), refs);
  if (card && card.asElement()) {
    await card.asElement().evaluate((el) =>
      el.scrollIntoView({ block: "start" })
    );
    await new Promise((r) => setTimeout(r, 250));
    await card.asElement().screenshot({
      path: join(dest, "06_참고자료_고충과재결.png"),
    });
    saveBoth("06_참고자료_고충과재결.png");
    console.log("saved 06_참고자료_고충과재결.png");
  }
}

await goto("http://127.0.0.1:3000/?guide=write");
await page.screenshot({
  path: join(dest, "03_write.png"),
  fullPage: true,
});
saveBoth("03_write.png");
console.log("saved 03_write.png");
await shotView("05_draft.png", ".draft-area");
await shotEl("05_의결서_초안.png", ".draft-area");

await browser.close();
console.log("dest", dest);
