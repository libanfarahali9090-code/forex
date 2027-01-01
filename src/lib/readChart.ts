import { findDate, parseChartText, parseStopLabel, runningExit } from './chartText';

/**
 * Small coloured text on a chart reads far better enlarged and as dark text on white. One capture can hold a
 * dark chart on a light page, so each small block is judged on its own.
 */
async function prepare(file: Blob, maxWidth: number) {
  const image = await createImageBitmap(file);
  const scale = Math.min(3, maxWidth / image.width);
  const canvas = document.createElement('canvas');
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { width, height } = canvas;
  const data = context.getImageData(0, 0, width, height);
  const p = data.data;
  const size = 48;
  for (let top = 0; top < height; top += size) {
    for (let left = 0; left < width; left += size) {
      const bottom = Math.min(top + size, height);
      const right = Math.min(left + size, width);
      let dark = 0;
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const i = (y * width + x) * 4;
          if (Math.max(p[i], p[i + 1], p[i + 2]) < 90) dark++;
        }
      }
      const isDark = dark > ((bottom - top) * (right - left)) / 2;
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const i = (y * width + x) * 4;
          // The strongest channel keeps red and green text bright on dark; the weakest keeps it dark on light.
          const v = isDark ? 255 - Math.max(p[i], p[i + 1], p[i + 2]) : Math.min(p[i], p[i + 1], p[i + 2]);
          p[i] = p[i + 1] = p[i + 2] = v;
        }
      }
    }
  }
  context.putImageData(data, 0, 0);
  return canvas;
}

/**
 * The stop loss and take profit labels are small red and green boxes with white writing. Each is found and read
 * on its own: cleaning up the whole picture can black them out, and small boxes are much quicker to read.
 */
async function readLabels(worker: Awaited<ReturnType<typeof start>>, file: Blob) {
  const image = await createImageBitmap(file);
  const shrink = Math.max(1, image.width / 1200);
  const small = document.createElement('canvas');
  small.width = Math.round(image.width / shrink);
  small.height = Math.round(image.height / shrink);
  const context = small.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, small.width, small.height);
  const { width, height } = small;
  const p = context.getImageData(0, 0, width, height).data;
  const colour = new Uint8Array(width * height);
  for (let i = 0; i < colour.length; i++) {
    const strong = Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
    colour[i] = strong > 120 && strong - Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) > 80 ? 1 : 0;
  }

  const texts: string[] = [];
  const boxes = filledBoxes(colour, width, height, 60).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 6);
  for (const box of boxes) {
    // White writing turns black and the red or green box turns white.
    const crop = enlarge(image, box, shrink, (r, g, b) => (200 - Math.min(r, g, b)) * 2.5);
    const text = (await worker.recognize(crop)).data.text.trim();
    // The box colour gives the sign, which is the smallest mark and often lost.
    const middle = context.getImageData(box.x + 1, box.y + 1, 1, 1).data;
    texts.push(text.replace(/^[^$\d]*\$/, middle[0] > middle[1] ? '-$' : '+$'));
  }
  return texts.join('\n');
}

type Box = { x: number; y: number; w: number; h: number };

/** Filled, wide, short boxes among the marked pixels: not a candle, a line or the whole of a dark chart. */
function filledBoxes(marked: Uint8Array, width: number, height: number, tallest: number) {
  const boxes: Box[] = [];
  for (let start = 0; start < marked.length; start++) {
    if (!marked[start]) continue;
    marked[start] = 0;
    const stack = [start];
    let left = width, right = 0, top = height, bottom = 0, count = 0;
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      count++;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
      for (const next of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (next >= 0 && next < marked.length && marked[next]) { marked[next] = 0; stack.push(next); }
      }
    }
    const w = right - left + 1;
    const h = bottom - top + 1;
    // A box can be as wide as the picture, like the chart's replay bar.
    if (w >= 40 && h >= 7 && h <= tallest && w >= h * 2.5 && count >= w * h * 0.55) boxes.push({ x: left, y: top, w, h });
  }
  return boxes;
}

/** One box, enlarged, with its writing turned dark on light. Shades of grey keep thin digits whole. */
function enlarge(image: ImageBitmap, box: Box, shrink: number, shade: (r: number, g: number, b: number) => number) {
  const sw = box.w * shrink;
  const sh = box.h * shrink;
  // About 50 pixels high reads best.
  const zoom = Math.max(1, 50 / sh);
  const crop = document.createElement('canvas');
  crop.width = sw * zoom + 40;
  crop.height = sh * zoom + 40;
  const c = crop.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, crop.width, crop.height);
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, box.x * shrink, box.y * shrink, sw, sh, 20, 20, sw * zoom, sh * zoom);
  const pixels = c.getImageData(0, 0, crop.width, crop.height);
  const q = pixels.data;
  for (let y = 20; y < crop.height - 20; y++) {
    for (let x = 20; x < crop.width - 20; x++) {
      const i = (y * crop.width + x) * 4;
      q[i] = q[i + 1] = q[i + 2] = shade(q[i], q[i + 1], q[i + 2]);
    }
  }
  c.putImageData(pixels, 0, 0);
  return crop;
}

/**
 * The chart shows a date in a small dark box or on its replay bar, which is missed when the whole picture is read. Such boxes are
 * found and read one at a time.
 */
async function readDateBox(worker: Awaited<ReturnType<typeof start>>, file: Blob) {
  const image = await createImageBitmap(file);
  const shrink = Math.max(1, image.width / 1000);
  const small = document.createElement('canvas');
  small.width = Math.round(image.width / shrink);
  small.height = Math.round(image.height / shrink);
  const context = small.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, small.width, small.height);
  const { width, height } = small;
  const p = context.getImageData(0, 0, width, height).data;
  const dark = new Uint8Array(width * height);
  // A grey box on a dark chart only stands out from the background by being a little lighter.
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < dark.length; i++) {
    const light = 0.299 * p[i * 4] + 0.587 * p[i * 4 + 1] + 0.114 * p[i * 4 + 2];
    dark[i] = light < 120 ? 1 : 0;
    grey[i] = light >= 40 && light < 120 ? 1 : 0;
  }

  // The date is on the scale at the bottom, so the lowest boxes are read first.
  const boxes = [...filledBoxes(dark, width, height, 40), ...filledBoxes(grey, width, height, 40)];
  for (const box of boxes.sort((a, b) => b.y - a.y).slice(0, 5)) {
    // Light writing on the dark box becomes black on white. A grey box left grey can be read as solid black.
    const crop = enlarge(image, box, shrink, (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b > 140 ? 0 : 255));
    const date = findDate((await worker.recognize(crop)).data.text);
    if (date) return date;
  }
  return '';
}

async function start() {
  const { createWorker, PSM } = await import('tesseract.js');
  const base = `${window.location.origin}/ocr`;
  const worker = await createWorker('eng', 1, { workerPath: `${base}/worker.min.js`, corePath: base, langPath: base });
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
  return worker;
}

// Starting the reader is slow, so one is kept ready while the trader is on the chart.
let reader: ReturnType<typeof start> | undefined;

/** Starts the reader before the first image. The library is only downloaded the first time it is needed. */
export function warmReader() {
  reader ??= start().catch((error: unknown) => {
    reader = undefined;
    throw error;
  });
  return reader;
}

export function stopReader() {
  void reader?.then((worker) => worker.terminate()).catch(() => {});
  reader = undefined;
}

/** Reads the image on this device: a quick smaller copy first, then a large one if that was not enough. */
export async function readChart(file: Blob, pip: number, direction: 'buy' | 'sell') {
  const worker = await warmReader();

  // Quickest and most exact: both labels read on their own.
  const labels = await readLabels(worker, file);
  const boxed = parseChartText(labels, pip);
  if (boxed) {
    // A dark chart can hide its date box from the search, so the whole picture is read if need be.
    const date = await readDateBox(worker, file) || findDate((await worker.recognize(await prepare(file, 2400))).data.text);
    return { ...boxed, date, exit: runningExit(labels, boxed) };
  }

  for (const width of [2400, 5000]) {
    const { data } = await worker.recognize(await prepare(file, width));
    const trade = parseChartText(data.text, pip);
    if (trade) return { ...trade, date: trade.date || await readDateBox(worker, file), exit: runningExit(data.text, trade) };
    // Only the stop label is in the picture: there is no take profit to fill. A "+$" means there is a
    // second label that the quick copy could not read, so the large one is tried first.
    if (width < 5000 && /\+\s*\$/.test(data.text)) continue;
    const partial = parseStopLabel(data.text, pip, direction);
    if (partial) return { ...partial, date: partial.date || await readDateBox(worker, file), direction, target: null, exit: null };
  }
  // The red label read on its own is still good when nothing else was.
  const stop = parseStopLabel(labels, pip, direction);
  return stop ? { ...stop, date: await readDateBox(worker, file), direction, target: null, exit: null } : null;
}
