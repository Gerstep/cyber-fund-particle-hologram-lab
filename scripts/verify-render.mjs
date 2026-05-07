import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { PNG } from "pngjs";
import { chromium } from "playwright-core";

const url = process.env.VERIFY_URL ?? "http://localhost:5174/";
const artifactsDir = path.resolve(".artifacts");

const chromeCandidates = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
];

const viewports = [
  { name: "desktop", width: 1440, height: 900, deviceScaleFactor: 1 },
  { name: "mobile", width: 390, height: 844, deviceScaleFactor: 2, isMobile: true },
];

const executablePath = await findExecutable(chromeCandidates);
await mkdir(artifactsDir, { recursive: true });

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ["--enable-webgl", "--ignore-gpu-blocklist"],
});

try {
  const results = [];

  for (const viewport of viewports) {
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: viewport.deviceScaleFactor,
      isMobile: viewport.isMobile,
    });
    const consoleErrors = [];

    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("pageerror", (error) => consoleErrors.push(error.message));

    await page.goto(url, { waitUntil: "load" });
    await page.locator("#hologram-canvas").waitFor({ state: "visible", timeout: 10000 });
    await page.waitForTimeout(1600);

    const presetCount = await page.locator(".preset").count();
    if (presetCount !== 6) {
      throw new Error(`${viewport.name}: expected 6 presets, found ${presetCount}`);
    }

    const interactionMode = page.locator("#interaction-mode");
    const interactionModeCount = await interactionMode.count();
    if (interactionModeCount !== 1) {
      throw new Error(`${viewport.name}: expected interaction mode control`);
    }

    const canvasBuffer = await page.locator("#hologram-canvas").screenshot({ type: "png" });
    const pageBuffer = await page.screenshot({ type: "png", fullPage: false });
    await writeFile(path.join(artifactsDir, `${viewport.name}.png`), pageBuffer);
    await writeFile(path.join(artifactsDir, `${viewport.name}-canvas.png`), canvasBuffer);

    const metrics = inspectPng(canvasBuffer);
    if (metrics.litRatio < 0.003) {
      throw new Error(`${viewport.name}: canvas appears blank (${formatPct(metrics.litRatio)} lit pixels)`);
    }
    if (metrics.lightRatio > 0.68) {
      throw new Error(`${viewport.name}: canvas appears overexposed (${formatPct(metrics.lightRatio)} light pixels)`);
    }
    if (metrics.colorSpread < 12) {
      throw new Error(`${viewport.name}: canvas lacks spectral color variation (${metrics.colorSpread.toFixed(1)})`);
    }
    if (consoleErrors.length > 0) {
      throw new Error(`${viewport.name}: console errors detected\n${consoleErrors.join("\n")}`);
    }

    if (viewport.isMobile) {
      await page.locator("#show-controls").click();
      await page.waitForTimeout(250);
    }

    await interactionMode.selectOption("vortex");
    const selectedInteraction = await interactionMode.inputValue();
    if (selectedInteraction !== "vortex") {
      throw new Error(`${viewport.name}: interaction mode did not update`);
    }
    await page.mouse.move(viewport.width * 0.42, viewport.height * 0.44);
    await page.mouse.move(viewport.width * 0.62, viewport.height * 0.38);

    await page.locator('[data-scene="flower"]').click();
    await page.waitForTimeout(900);
    const flowerLabel = await page.locator("#figure-label").textContent();
    if (!flowerLabel?.includes("FLOWER")) {
      throw new Error(`${viewport.name}: preset interaction did not update figure label`);
    }

    results.push({
      viewport: viewport.name,
      lit: formatPct(metrics.litRatio),
      light: formatPct(metrics.lightRatio),
      dark: formatPct(metrics.darkRatio),
      colorSpread: metrics.colorSpread.toFixed(1),
      errors: consoleErrors.length,
    });

    await page.close();
  }

  console.table(results);
} finally {
  await browser.close();
}

async function findExecutable(candidates) {
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Try the next installed browser candidate.
    }
  }
  return undefined;
}

function inspectPng(buffer) {
  const png = PNG.sync.read(buffer);
  let lit = 0;
  let light = 0;
  let dark = 0;
  let total = 0;
  let minR = 255;
  let minG = 255;
  let minB = 255;
  let maxR = 0;
  let maxG = 0;
  let maxB = 0;

  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      const i = (png.width * y + x) * 4;
      const r = png.data[i];
      const g = png.data[i + 1];
      const b = png.data[i + 2];
      const a = png.data[i + 3];
      if (a < 8) continue;

      total += 1;
      const brightness = (r + g + b) / 3;
      if (brightness > 24) lit += 1;
      if (brightness > 210) light += 1;
      if (brightness < 16) dark += 1;

      if (brightness > 24) {
        minR = Math.min(minR, r);
        minG = Math.min(minG, g);
        minB = Math.min(minB, b);
        maxR = Math.max(maxR, r);
        maxG = Math.max(maxG, g);
        maxB = Math.max(maxB, b);
      }
    }
  }

  return {
    litRatio: lit / total,
    lightRatio: light / total,
    darkRatio: dark / total,
    colorSpread: Math.max(maxR - minR, maxG - minG, maxB - minB),
  };
}

function formatPct(value) {
  return `${(value * 100).toFixed(2)}%`;
}
