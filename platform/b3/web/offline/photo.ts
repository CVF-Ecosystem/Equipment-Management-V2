const MAX_SIDE = 1600;
const MAX_BYTES = 2 * 1024 * 1024;

// Returns the picture upright, at most 1600 pixels, as base64 JPEG. Drawing it again drops the
// location and camera data. Fails for a file the browser cannot read.
export async function preparePhoto(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d')!;
    // JPEG has no transparency.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.5]) {
      const url = canvas.toDataURL('image/jpeg', quality);
      const data = url.slice(url.indexOf(',') + 1);
      if (data.length * 3 / 4 <= MAX_BYTES) return data;
    }
    throw new Error('SIZE');
  } finally {
    bitmap.close();
  }
}
