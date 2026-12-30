const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_INPUT_BYTES = 8 * 1024 * 1024;

export function fileToProfilePicture(file, { maxSize = 512, quality = 0.82 } = {}) {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return Promise.reject(new Error('Choose a PNG, JPG or WebP image.'));
  }
  if (file.size > MAX_INPUT_BYTES) {
    return Promise.reject(new Error('Choose an image smaller than 8 MB.'));
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      try {
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        reject(new Error('Could not process this image. Try another one.'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read this image. Try another one.'));
    };

    image.src = objectUrl;
  });
}
