// Unlimited free client-side OCR (rus + eng) via on-demand Tesseract.js CDN loader.
// Runs 100% on the user's device — zero API limits, zero server cost, total privacy.

interface TesseractGlobal {
  recognize: (
    image: string,
    langs: string,
    options?: {
      logger?: (m: { status?: string; progress?: number }) => void;
    }
  ) => Promise<{ data: { text: string } }>;
}

let loaderPromise: Promise<TesseractGlobal> | null = null;

function loadTesseract(): Promise<TesseractGlobal> {
  const win = window as unknown as { Tesseract?: TesseractGlobal };
  if (win.Tesseract) return Promise.resolve(win.Tesseract);
  if (loaderPromise) return loaderPromise;

  loaderPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    script.async = true;
    script.onload = () => {
      if (win.Tesseract) resolve(win.Tesseract);
      else reject(new Error('Tesseract.js не инициализировался'));
    };
    script.onerror = () => {
      loaderPromise = null;
      reject(new Error('Не удалось загрузить движок OCR (проверьте интернет)'));
    };
    document.head.appendChild(script);
  });

  return loaderPromise;
}

export async function runUnlimitedBrowserOcr(
  imageDataUrl: string,
  onProgress?: (pct: number, statusText: string) => void
): Promise<string> {
  onProgress?.(10, 'Загрузка бесплатного OCR-движка (rus+eng)…');
  const Tesseract = await loadTesseract();
  const result = await Tesseract.recognize(imageDataUrl, 'rus+eng', {
    logger: (m) => {
      const pct = Math.round((m.progress || 0) * 100);
      if (m.status === 'loading language traineddata') {
        onProgress?.(Math.max(15, Math.min(60, pct)), 'Загрузка русского словаря OCR (кэшируется)…');
      } else if (m.status === 'recognizing text') {
        onProgress?.(Math.max(60, Math.min(99, 55 + Math.round(pct * 0.45))), `Чтение текста со скрина (${pct}%)…`);
      }
    },
  });
  onProgress?.(100, 'Текст распознан');
  return (result?.data?.text || '').trim();
}
