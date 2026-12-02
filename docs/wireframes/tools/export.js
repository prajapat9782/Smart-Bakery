// Export every <section class="frame"> in a wireframe HTML file to PNG.
// Usage: node docs/wireframes/tools/export.js docs/wireframes/src/web.html docs/wireframes/web [scale]
// Needs Playwright with Chromium (pre-installed in the cloud dev container).
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

(async () => {
  const [html, outDir, scale] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: Number(scale) || 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("file://" + path.resolve(html));
  await page.waitForTimeout(500);
  for (const frame of await page.$$("section.frame")) {
    const id = await frame.getAttribute("id");
    // report clipped content so layouts can be fixed before export
    const clipped = await frame.evaluate((f) =>
      [...f.querySelectorAll(".content, .pbody, .card")]
        .filter((c) => c.scrollHeight > c.clientHeight + 2 && getComputedStyle(c).overflow === "hidden")
        .map((c) => `${c.className}:${c.scrollHeight - c.clientHeight}px`)
        .slice(0, 3)
    );
    await frame.screenshot({ path: path.join(outDir, `${id}.png`) });
    console.log(id, clipped.length ? "CLIPPED " + clipped.join(" ") : "ok");
  }
  if (errors.length) console.log("page errors:", errors);
  await browser.close();
})();
