/*
 * Prints the page's own words onto a canvas, letter for letter where the browser set them, so that the cloth
 * and the text a reader can select are the same words in the same places.
 */
import type { Quiet } from './silk';

/** `scale` is canvas pixels for each CSS pixel. Returns where the cloth should lie calm. */
export function printSheet(canvas: HTMLCanvasElement, parts: HTMLElement[], stage: HTMLElement, scale: number): Quiet {
  const w = stage.clientWidth, h = stage.clientHeight, from = stage.getBoundingClientRect(), c = canvas.getContext('2d', { willReadFrequently: false })!;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const sx = canvas.width / w, sy = canvas.height / h;
  c.setTransform(sx, 0, 0, sy, 0, 0);
  c.clearRect(0, 0, w, h);
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#fff';
  c.fontKerning = 'none'; // each letter goes where the browser put it, so its kerning is already in
  const range = document.createRange(), all = <T extends Element>(what: string) => parts.flatMap((part) => [...part.querySelectorAll<T & Element>(what)]);
  // A button is printed solid, with its word left out of the ink.
  for (const el of all<HTMLElement>('[data-solid]')) { const r = el.getBoundingClientRect(); c.beginPath(); c.roundRect(r.left - from.left, r.top - from.top, r.width, r.height, r.height / 2); c.fill(); }
  for (const part of parts) for (let walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT), node = walk.nextNode(); node; node = walk.nextNode()) {
    const el = node.parentElement!, style = getComputedStyle(el), text = node.textContent ?? '';
    if (!text.trim() || style.opacity === '0') continue;
    c.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    c.globalAlpha = +(el.dataset.ink ?? 1);
    const box = c.measureText('H');
    c.globalCompositeOperation = el.closest('[data-solid]') ? 'destination-out' : 'source-over';
    for (let i = 0; i < text.length; i++) {
      if (/\s/.test(text[i]!)) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect(), up = box.fontBoundingBoxAscent, down = box.fontBoundingBoxDescent;
      c.fillText(text[i]!, r.left - from.left, r.top - from.top + (r.height - up - down) / 2 + up);
    }
  }
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  for (const svg of all<SVGSVGElement>('svg')) {
    const r = svg.getBoundingClientRect(), box = svg.viewBox.baseVal, k = r.width / box.width;
    c.save();
    c.translate(r.left - from.left, r.top - from.top);
    c.scale(k, k);
    for (const path of svg.querySelectorAll('path')) c.fill(new Path2D(path.getAttribute('d')!));
    for (const bar of svg.querySelectorAll('rect')) { c.beginPath(); c.roundRect(bar.x.baseVal.value, bar.y.baseVal.value, bar.width.baseVal.value, bar.height.baseVal.value, bar.rx.baseVal.value); c.fill(); }
    c.restore();
  }
  for (const img of all<HTMLImageElement>('img')) {
    if (!img.complete || !img.naturalWidth) continue;
    const r = img.getBoundingClientRect();
    c.drawImage(img, r.left - from.left, r.top - from.top, r.width, r.height);
  }
  c.globalCompositeOperation = 'source-in';
  c.fillRect(0, 0, w, h);
  // On black: WebGL divides a see-through canvas by its alpha, which would leave every edge of a letter solid.
  c.globalCompositeOperation = 'destination-over';
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'source-over';
  return all<HTMLElement>('[data-quiet]').map((el) => {
    const r = el.getBoundingClientRect();
    return [(r.left + r.width / 2 - from.left) / w, 1 - (r.top + r.height / 2 - from.top) / h, r.width / 2 / w, r.height / 2 / h];
  });
}
