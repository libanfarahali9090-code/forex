import { parseChartText, parseStopLabel, runningExit } from './chartText';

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
  for (const width of [2400, 5000]) {
    const { data } = await worker.recognize(await prepare(file, width));
    const trade = parseChartText(data.text, pip);
    if (trade) return { ...trade, exit: runningExit(data.text, trade) };
    // Only the stop label is in the picture: there is no take profit to fill. A "+$" means there is a
    // second label that the quick copy could not read, so the large one is tried first.
    if (width < 5000 && /\+\s*\$/.test(data.text)) continue;
    const partial = parseStopLabel(data.text, pip, direction);
    if (partial) return { ...partial, direction, target: null, exit: null };
  }
  return null;
}
