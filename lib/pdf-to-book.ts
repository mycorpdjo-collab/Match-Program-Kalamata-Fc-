'use client';

export interface ConvertedBook {
  cover: string;
  pages: string[];
  back: string;
  totalPdfPages: number;
  width: number;
  height: number;
}

/**
 * Converts a PDF File into high-resolution images ready for the 3D Book Engine.
 * Page 1 -> Cover
 * Pages 2 .. N-1 -> Book Pages (leaves)
 * Page N -> Back Cover
 */
export async function convertPdfToBook(
  file: File,
  onProgress?: (current: number, total: number, message: string) => void
): Promise<ConvertedBook> {
  // Dynamically import pdfjs-dist in the browser
  const pdfjsLib = await import('pdfjs-dist');
  
  // Configure worker
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
  }

  onProgress?.(0, 100, 'Φόρτωση αρχείου PDF...');
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const numPages = pdf.numPages;

  if (numPages < 2) {
    throw new Error('Το αρχείο PDF πρέπει να περιέχει τουλάχιστον 2 σελίδες (εξώφυλλο και οπισθόφυλλο).');
  }

  const TARGET_WIDTH = 1024;
  const renderedPages: string[] = [];
  let baseWidth = 495;
  let baseHeight = 700;

  for (let i = 1; i <= numPages; i++) {
    onProgress?.(i, numPages, `Επεξεργασία σελίδας ${i} από ${numPages}...`);
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    
    if (i === 1) {
      baseWidth = viewport.width;
      baseHeight = viewport.height;
    }

    const scale = TARGET_WIDTH / viewport.width;
    const scaledViewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = scaledViewport.width;
    canvas.height = scaledViewport.height;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }

    // Fill white background for pages that might have transparency
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport: scaledViewport,
    }).promise;

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    renderedPages.push(dataUrl);
  }

  // All pages from the PDF become the inside pages of the book
  // (The hardcover always remains the iconic Kalamata 3D cover with dynamic text & date)
  const insidePages = [...renderedPages];

  // In a 3D book, inside pages must be even (2 pages per physical leaf)
  // If odd, append a clean endpaper page so spreads align
  if (insidePages.length % 2 !== 0) {
    const canvas = document.createElement('canvas');
    canvas.width = TARGET_WIDTH;
    canvas.height = Math.round(TARGET_WIDTH * (baseHeight / baseWidth));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#231f20';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      insidePages.push(canvas.toDataURL('image/jpeg', 0.85));
    }
  }

  onProgress?.(numPages, numPages, 'Η μετατροπή ολοκληρώθηκε!');

  return {
    cover: '', // Preserves dynamic Kalamata hardcover
    pages: insidePages,
    back: '',
    totalPdfPages: numPages,
    width: baseWidth,
    height: baseHeight,
  };
}
