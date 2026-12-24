/*
 * Takes the stills of Home and About from the running world: public/roof/, public/journey/, public/cuts/.
 *   pnpm dev, then: node scripts/stills.mjs [roof] [journey] [cuts]
 * CHROME and SITE override where Chrome is and what it opens. Prints each file's size: a cut-out whose
 * shape changed needs its width and height changed in `cuts`, src/data/site.ts.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const SITE = process.env.SITE ?? 'http://localhost:3000';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9334, root = join(import.meta.dirname, '..', 'public');
const asked = process.argv.slice(2), wants = (part) => !asked.length || asked.includes(part);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'stills-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--use-angle=metal', '--enable-gpu', 'about:blank'], { stdio: 'ignore' });

async function connect() {
  for (let i = 0; i < 60; i++) {
    const page = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => null);
    if (page) return page.webSocketDebuggerUrl;
    await wait(250);
  }
  throw new Error('Chrome did not start');
}

try {
  const ws = new WebSocket(await connect()), waiting = new Map();
  let id = 0;
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m.result ?? m); waiting.delete(m.id); };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const open = async (path, width, height, ready) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1.5, mobile: false });
    await send('Page.navigate', { url: SITE + path });
    for (let i = 0; i < 240; i++) { await wait(500); if (await run(ready).catch(() => false)) return wait(3000); }
    throw new Error(`${path} never got ready: is \`pnpm dev\` up?`);
  };
  /** Run in the page: `source` (a canvas, or a data URL to trim to what is on it) as webp, `width` across. */
  const save = async (source, width, quality, file) => {
    const { url, size } = await run(`(async () => {
      let from = ${source}, box = { x: 0, y: 0, w: from.width, h: from.height };
      if (typeof from === 'string') {
        const image = new Image(); image.src = from; await image.decode(); from = image;
        const c = new OffscreenCanvas(image.width, image.height), g = c.getContext('2d'); g.drawImage(image, 0, 0);
        const { data } = g.getImageData(0, 0, c.width, c.height); let l = c.width, r = 0, t = c.height, b = 0;
        for (let i = 3, n = 0; i < data.length; i += 4, n++) if (data[i] > 8) { const x = n % c.width, y = (n / c.width) | 0; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
        box = { x: l, y: t, w: r - l + 1, h: b - t + 1 };
      }
      const out = document.createElement('canvas'); out.width = ${width}; out.height = Math.round((box.h * ${width}) / box.w);
      const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, box.x, box.y, box.w, box.h, 0, 0, out.width, out.height);
      return { url: out.toDataURL('image/webp', ${quality}), size: [out.width, out.height] };
    })()`);
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), bytes);
    console.log(file, size.join('×'), `${Math.round(bytes.length / 1024)} KB`);
  };
  await send('Page.enable');

  if (wants('roof')) for (const [shape, w, h, widths] of [['wide', 1920, 1200, [1600, 2880]], ['tall', 800, 1600, [800, 1200]]]) {
    await open('/', w, h, '!!window.__roof?.ready');
    await run(`document.querySelector('[data-opening]').style.maxHeight = 'none'`);
    await wait(2000);
    for (const width of widths) await save('(__roof.draw(0), __roof.canvas)', width, 0.84, `roof/${shape}-${width}.webp`);
  }
  const flying = `document.querySelector('[data-opening]')?.dataset.up !== undefined && !!window.__flight`;
  if (wants('journey')) for (const [shape, w, h, width] of [['wide', 1600, 1000, 2000], ['tall', 800, 1600, 1000]]) {
    await open('/about', w, h, flying);
    const names = ['campus', 'new-york', 'between', 'san-francisco', 'ship'];
    for (let i = 0; i < names.length; i++) {
      await run(`scrollTo({ top: innerHeight * __flight.rest[${i}], behavior: 'instant' })`);
      await wait(2000);
      await save(`(__flight.f.draw(__flight.rest[${i}], 0, [0, 0]), __flight.f.canvas)`, width, 0.82, `journey/${names[i]}-${shape}.webp`);
    }
  }
  if (wants('cuts')) {
    await open('/about', 900, 700, flying);
    for (const name of ['dinner', 'reunion', 'hike', 'talk', 'come', 'planet']) await save(`await __flight.cut('${name}', ${name === 'planet' ? 2400 : 1800})`, name === 'planet' ? 1280 : 960, 0.84, `cuts/${name}.webp`);
  }
  ws.close();
} finally {
  chrome.kill();
  await wait(500);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
