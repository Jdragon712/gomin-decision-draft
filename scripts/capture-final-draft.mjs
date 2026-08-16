import puppeteer from "puppeteer-core";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROAD_DRAFT } from "../lib/guide-shot.ts";

const dest = join(
  process.env.HOME,
  "Desktop/AI 발표자료/고충민원 의결서 초안 생성기/01_화면캡처"
);
const docs = join(
  process.env.HOME,
  "Desktop/Hermes/X수익화/고충의결서-드래프트/docs/screenshots"
);
const drafts = join(
  process.env.HOME,
  "Desktop/AI 발표자료/고충민원 의결서 초안 생성기/03_예시_초안"
);
mkdirSync(dest, { recursive: true });
mkdirSync(docs, { recursive: true });
mkdirSync(drafts, { recursive: true });

const browser = await puppeteer.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--hide-scrollbars"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });

function saveBoth(name) {
  copyFileSync(join(dest, name), join(docs, name));
}

async function goto(url) {
  await page.goto(url, { waitUntil: "networkidle0", timeout: 45000 });
  await new Promise((r) => setTimeout(r, 900));
}

async function shotFull(name) {
  await page.screenshot({ path: join(dest, name), fullPage: true });
  saveBoth(name);
  console.log("saved", name);
}

async function shotView(name) {
  await page.screenshot({ path: join(dest, name), fullPage: false });
  saveBoth(name);
  console.log("saved", name);
}

async function scrollArea(selector, where) {
  await page.$eval(selector, (el, pos) => {
    if (pos === "end") el.scrollTop = el.scrollHeight;
    else if (pos === "mid") el.scrollTop = el.scrollHeight * 0.55;
    else el.scrollTop = 0;
  }, where);
  await new Promise((r) => setTimeout(r, 250));
}

await goto("http://127.0.0.1:3000/?guide=done");
await shotFull("05_최종초안_전체.png");

const draft = await page.$(".draft-area");
if (draft) {
  await draft.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await new Promise((r) => setTimeout(r, 250));
  await scrollArea(".draft-area", "start");
  await shotView("05_최종초안_표제와주문.png");
  await scrollArea(".draft-area", "mid");
  await shotView("05_최종초안_판단.png");
  await scrollArea(".draft-area", "end");
  await shotView("05_최종초안_결론.png");
  await draft.screenshot({ path: join(dest, "05_의결서_초안.png") });
  saveBoth("05_의결서_초안.png");
  console.log("saved 05_의결서_초안.png");
}

const review = await page.$(".review-box");
if (review) {
  await review.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await new Promise((r) => setTimeout(r, 250));
  await review.screenshot({ path: join(dest, "04_내용검토_추천결과.png") });
  saveBoth("04_내용검토_추천결과.png");
  console.log("saved 04_내용검토_추천결과.png");
}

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

writeFileSync(join(drafts, "03_신설도로_의결서_초안.txt"), ROAD_DRAFT, "utf8");
const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"></head><body><pre style="font-family:'Batang','Times New Roman',serif;font-size:12pt;line-height:1.8;white-space:pre-wrap;">${ROAD_DRAFT.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre></body></html>`;
writeFileSync(join(drafts, "03_신설도로_의결서_초안.doc"), doc, "utf8");
console.log("saved draft files");

await browser.close();
