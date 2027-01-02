/** Loads a picture the way the page shows one: it follows the camera's rotation and copes with very large photos. */
function load(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('unreadable'));
    image.src = url;
  });
}

/** Crops the middle square of a picture and shrinks it, so a phone photo becomes a few kilobytes. */
export async function smallPhoto(file: File, size = 192) {
  const url = URL.createObjectURL(file);
  try {
    const image = await load(url);
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side) throw new Error('unreadable');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d')!;
    // A see-through picture would otherwise turn black as a JPEG.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}
