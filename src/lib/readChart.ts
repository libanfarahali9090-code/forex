import { findDate, finishedExit, parseByMoney, parseChartText, parseStopLabel, runningExit, type ChartTrade } from './chartText';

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

/**
 * On a light chart the labels are only red and green writing, with the price and pips in grey beside it. The
 * coloured words are found, and the line starting at each is read on its own.
 */
async function readLines(worker: Awaited<ReturnType<typeof start>>, file: Blob, contrast: number, tilted = false) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const { width, height } = canvas;
  const p = context.getImageData(0, 0, width, height).data;

  const { PSM } = await import('tesseract.js');
  // Each crop is one line, and reading it as such keeps the price and pips in order.
  await worker.setParameters({ tessedit_pageseg_mode: tilted ? PSM.SPARSE_TEXT : PSM.SINGLE_LINE });
  const texts: string[] = [];
  for (const sign of ['-', '+']) {
    const marked = new Uint8Array(width * height);
    for (let i = 0; i < marked.length; i++) {
      const r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2];
      marked[i] = (sign === '-' ? r - Math.max(g, b) : g - r) > 30 ? 1 : 0;
    }
    // Letters are small and full of gaps. Candles are solid, so they are left out.
    const letters = shapes(marked, width, height)
      .filter((s) => s.h >= 5 && s.h <= 40 && s.w <= s.h * 10 && !(s.h >= 8 && s.count > s.w * s.h * 0.85))
      .sort((a, b) => a.x - b.x);
    // Letters close together on one line make a word.
    const words: (Box & { letters: number })[] = [];
    for (const l of letters) {
      const word = words.find((w) => Math.abs(w.y + w.h / 2 - (l.y + l.h / 2)) < w.h / 2 && l.x - (w.x + w.w) < w.h);
      if (!word) {
        words.push({ x: l.x, y: l.y, w: l.w, h: l.h, letters: 1 });
        continue;
      }
      const top = Math.min(word.y, l.y);
      word.h = Math.max(word.y + word.h, l.y + l.h) - top;
      word.w = Math.max(word.x + word.w, l.x + l.w) - word.x;
      word.y = top;
      word.letters++;
    }
    for (const word of words.filter((w) => w.w >= w.h * 2.5).sort((a, b) => b.letters - a.letters).slice(0, 12)) {
      const x = Math.max(0, word.x - word.h);
      const y = Math.max(0, word.y - Math.round(word.h / 2));
      // The price and pips follow the amount, within a few times its width.
      // A tilted line climbs or drops out of a tight crop, so more is taken above and below it.
      const line = tilted
        ? { x, y: Math.max(0, word.y - word.h * 2), w: Math.min(word.w * 6, width - x), h: Math.min(word.h * 5, height - Math.max(0, word.y - word.h * 2)) }
        : { x, y, w: Math.min(word.w * 6, width - x), h: Math.min(word.h * 2, height - y) };
      // A photographed screen is never pure white, so its own background level is treated as white.
      const paper = tilted ? background(context.getImageData(line.x, line.y, line.w, line.h).data) : 255;
      const crop = enlarge(image, line, 1, (r, g, b) => 255 - (paper - Math.min(r, g, b)) * contrast);
      const text = (await worker.recognize(crop)).data.text.trim();
      // The words say what happened to the trade, so a line that has them is kept as it is.
      texts.push(/running|[wv][o0]n|l[o0]st/i.test(text) ? text : text.replace(/^[^$\d]*\$/, `${sign}$`));
    }
  }
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
  return texts.join('\n');
}

type Box = { x: number; y: number; w: number; h: number };

/** The usual brightness behind the writing: the middle value of the pixels. */
function background(p: Uint8ClampedArray) {
  const shades = new Uint32Array(256);
  for (let i = 0; i < p.length; i += 4) shades[Math.min(p[i], p[i + 1], p[i + 2])]++;
  let level = 0;
  for (let seen = shades[0]; seen < p.length / 8 && level < 255; seen += shades[++level]);
  return level;
}

/** Filled, wide, short boxes among the marked pixels: not a candle, a line or the whole of a dark chart. */
function filledBoxes(marked: Uint8Array, width: number, height: number, tallest: number) {
  // A box can be as wide as the picture, like the chart's replay bar.
  return shapes(marked, width, height)
    .filter(({ w, h, count }) => w >= 40 && h >= 7 && h <= tallest && w >= h * 2.5 && count >= w * h * 0.55);
}

/** The joined-up patches of marked pixels. The marks are cleared as they are counted. */
function shapes(marked: Uint8Array, width: number, height: number) {
  const found: (Box & { count: number })[] = [];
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
    found.push({ x: left, y: top, w: right - left + 1, h: bottom - top + 1, count });
  }
  return found;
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
    // Light writing on the dark box becomes black on white, with shades kept so that a 9 is not read as a 0.
    const crop = enlarge(image, box, shrink, (r, g, b) => (190 - (0.299 * r + 0.587 * g + 0.114 * b)) * 2.5);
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

  /** Adds the date and, for a picture taken at the end of the trade, the exit price. */
  async function complete(trade: ChartTrade, text: string) {
    let whole: Promise<string> | undefined;
    const readWhole = () => whole ??= prepare(file, 2400).then((picture) => worker.recognize(picture)).then((r) => r.data.text);
    // A dark chart can hide its date box from the search, so the whole picture is read if need be.
    const date = await readDateBox(worker, file) || findDate(await readWhole());
    const exit = runningExit(text, trade) ?? finishedExit(text, trade) ?? finishedExit(await readWhole(), trade);
    return { ...trade, date, exit };
  }

  // Quickest and most exact: both labels read on their own.
  const labels = await readLabels(worker, file);
  const boxed = parseChartText(labels, pip);
  if (boxed) return complete(boxed, labels);

  // The same for labels that are only coloured writing.
  // The grey price and pips are faint, so they are darkened a lot, then less if a blurry picture needs it.
  let lines = '';
  for (const contrast of [3, 2]) {
    lines = await readLines(worker, file, contrast);
    const written = parseChartText(lines, pip);
    if (written) return complete(written, lines);
  }

  // The take profit can be confirmed by the money on the labels when its pips are unreadable.
  const read = `${labels}\n${lines}`;
  const byMoney = parseByMoney(read, pip);
  if (byMoney) return complete(byMoney, read);

  let seen = read;
  for (const width of [2400, 5000]) {
    const { data } = await worker.recognize(await prepare(file, width));
    seen = `${seen}\n${data.text}`;
    const trade = parseChartText(data.text, pip) ?? parseByMoney(seen, pip);
    if (trade) return { ...trade, date: await readDateBox(worker, file) || trade.date, exit: runningExit(data.text, trade) ?? finishedExit(data.text, trade) };
    // Only the stop label is in the picture: there is no take profit to fill. A "+$" means there is a
    // second label that the quick copy could not read, so the large one is tried first.
    // A second label also makes the piece-by-piece reading below worth trying first.
    if (/\+\s*\$/.test(data.text)) continue;
    const partial = parseStopLabel(data.text, pip, direction);
    if (partial) return { ...partial, date: await readDateBox(worker, file) || partial.date, direction, target: null, exit: null };
  }
  // A photo of the screen is tilted and grainy: a roomier piece around each label is read, shrunk if the
  // writing is large, which smooths the screen's dots.
  for (const contrast of [2, 1.5, 3]) {
    const roomy = await readLines(worker, file, contrast, true);
    lines = `${lines}\n${roomy}`;
    seen = `${seen}\n${roomy}`;
    const photographed = parseChartText(lines, pip) ?? parseByMoney(seen, pip);
    if (photographed) return complete(photographed, lines);
  }
  // The red label read on its own is still good when nothing else was.
  const stop = parseStopLabel(labels, pip, direction) ?? parseStopLabel(lines, pip, direction) ?? parseStopLabel(seen, pip, direction);
  return stop ? { ...stop, date: await readDateBox(worker, file) || stop.date, direction, target: null, exit: null } : null;
}
