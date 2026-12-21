import engine from "@sparticuz/chromium";
import { chromium } from "playwright";
import fs from "node:fs";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (await engine.executablePath()),
  args: engine.args,
});
const page = await browser.newPage();
let cup = fs
  .readFileSync("src/Art.jsx", "utf8")
  .split("function Cup(){return ")[1]
  .split("</svg>")[0]
  .replace(
    /\{\[0,1,2\].*?\}<\/g>/,
    Array.from(
      { length: 15 },
      (_, i) =>
        '<circle r="5" cx="' +
        (53 + (i % 5) * 24 + (Math.floor(i / 5) % 2) * 12) +
        '" cy="' +
        (65 + Math.floor(i / 5) * 18) +
        '"/>',
    ).join("") + "</g>",
  )
  .replaceAll("strokeWidth", "stroke-width")
  .replaceAll("clipPath=", "clip-path=")
  .replaceAll("strokeLinecap", "stroke-linecap")
  .replaceAll("strokeLinejoin", "stroke-linejoin");
for (const n of [180, 192, 512]) {
  await page.setViewportSize({ width: n, height: n });
  await page.setContent(
    "<style>body{margin:0;background:#fce2af;display:grid;place-items:center;height:100vh}svg{width:88%}</style>" +
      cup +
      "</svg>",
  );
  await page.screenshot({ path: "public/icon-" + n + ".png" });
}
await browser.close();
