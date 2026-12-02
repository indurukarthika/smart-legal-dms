import { PDFDocument, degrees } from 'pdf-lib';

export interface ScannedPage {
  id: string;
  dataUrl: string;
  name: string;
  rotation: number; // 0, 90, 180, 270
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load captured page image.'));
    img.src = dataUrl;
  });
}

async function dataUrlToJpegBytes(dataUrl: string): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const img = await loadImage(dataUrl);
  const canvas = document.createElement('canvas');
  const maxDim = 2000;
  let w = img.naturalWidth || img.width || 1200;
  let h = img.naturalHeight || img.height || 1600;
  if (w > maxDim || h > maxDim) {
    const scale = Math.min(maxDim / w, maxDim / h);
    w = Math.round(w * scale);
    h = Math.round(h * scale);
  }
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode scan page.'))),
      'image/jpeg',
      0.88
    );
  });
  const arrayBuffer = await blob.arrayBuffer();
  return { bytes: new Uint8Array(arrayBuffer), width: w, height: h };
}

export async function buildMultiPagePdfFile(
  pages: ScannedPage[],
  filename = 'scanned_document.pdf'
): Promise<File> {
  if (pages.length === 0) {
    throw new Error('At least one scanned page is required to generate a PDF.');
  }

  const pdfDoc = await PDFDocument.create();

  for (const pageItem of pages) {
    const { bytes, width, height } = await dataUrlToJpegBytes(pageItem.dataUrl);
    const embedded = await pdfDoc.embedJpg(bytes);

    const rot = ((pageItem.rotation % 360) + 360) % 360;
    const swapped = rot === 90 || rot === 270;
    const pageW = swapped ? height : width;
    const pageH = swapped ? width : height;

    const page = pdfDoc.addPage([pageW, pageH]);

    if (rot === 0) {
      page.drawImage(embedded, { x: 0, y: 0, width, height });
    } else if (rot === 90) {
      page.drawImage(embedded, {
        x: pageW,
        y: 0,
        width,
        height,
        rotate: degrees(90),
      });
    } else if (rot === 180) {
      page.drawImage(embedded, {
        x: pageW,
        y: pageH,
        width,
        height,
        rotate: degrees(180),
      });
    } else if (rot === 270) {
      page.drawImage(embedded, {
        x: 0,
        y: pageH,
        width,
        height,
        rotate: degrees(270),
      });
    }
  }

  const pdfBytes = await pdfDoc.save();
  const safeCopy = new Uint8Array(pdfBytes);
  return new File([safeCopy.buffer], filename, { type: 'application/pdf' });
}
