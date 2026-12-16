/**
 * Compresses large phone/desktop screenshots smoothly on the client before sending
 * to Vision AI — keeps text razor-sharp while cutting upload size ~5x.
 */
export function compressImageFile(file: File, maxDimension = 1440, quality = 0.86): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const originalUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve({ dataUrl: originalUrl, mimeType: file.type || 'image/png' });
      img.onload = () => {
        const { width, height } = img;
        if (width <= maxDimension && height <= maxDimension && file.size < 450_000) {
          resolve({ dataUrl: originalUrl, mimeType: file.type || 'image/png' });
          return;
        }
        const scale = Math.min(1, maxDimension / Math.max(width, height));
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: originalUrl, mimeType: file.type || 'image/png' });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve({ dataUrl: compressed, mimeType: 'image/jpeg' });
      };
      img.src = originalUrl;
    };
    reader.readAsDataURL(file);
  });
}
