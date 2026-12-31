// Takes a picture of the chart. The browser asks once; later pictures need only a click.

let stream: MediaStream | undefined;
let video: HTMLVideoElement | undefined;

export const canCapture = () => Boolean(navigator.mediaDevices?.getDisplayMedia);

export function stopCapture() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = video = undefined;
}

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export async function captureElement(element: Element): Promise<File> {
  if (!stream?.active) {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'browser' }, audio: false, preferCurrentTab: true,
    } as DisplayMediaStreamOptions);
    video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    await video.play();
  }
  element.scrollIntoView({ block: 'nearest' });
  // Lets the permission box close and a fresh frame arrive.
  await wait(600);

  const frame = video!;
  const box = element.getBoundingClientRect();
  // Only a capture of this tab can be cut down to the chart. A window or screen is kept whole.
  const tab = stream.getVideoTracks()[0].getSettings().displaySurface === 'browser';
  const scale = frame.videoWidth / window.innerWidth;
  const x = tab ? Math.max(0, box.left * scale) : 0;
  const y = tab ? Math.max(0, box.top * scale) : 0;
  const width = tab ? Math.min(box.width * scale, frame.videoWidth - x) : frame.videoWidth;
  const height = tab ? Math.min(box.height * scale, frame.videoHeight - y) : frame.videoHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(frame, x, y, width, height, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('No picture');
  return new File([blob], 'chart.png', { type: 'image/png' });
}
