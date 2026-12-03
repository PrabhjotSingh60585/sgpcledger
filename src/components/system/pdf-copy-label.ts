import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export type PdfCopyLabel = 'Edited copy' | 'Page extract' | 'Data extract';

export async function labelPdfCopy(bytes: Uint8Array<ArrayBuffer>, label: PdfCopyLabel) {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  const font = await document.embedFont(StandardFonts.HelveticaBold);
  const caption = `${label.toUpperCase()} - ORIGINAL VERIFICATION DOES NOT APPLY`;
  const textWidth = font.widthOfTextAtSize(caption, 1);
  for (const page of document.getPages()) {
    const { x, y, width, height } = page.getCropBox();
    const inset = Math.min(8, width / 10, height / 10);
    const size = Math.min(9, (width - 2 * inset) / textWidth, (height - 2 * inset) / 2);
    const boxWidth = textWidth * size + 2 * inset;
    page.drawRectangle({ x, y, width: boxWidth, height: size + 2 * inset, color: rgb(1, 0.96, 0.84) });
    page.drawText(caption, { x: x + inset, y: y + inset, size, font, color: rgb(0.43, 0.22, 0.04) });
  }
  const originalTitle = document.getTitle();
  document.setTitle(originalTitle ? `${label} - ${originalTitle}` : label);
  document.setSubject(caption);
  return new Uint8Array(await document.save({ updateFieldAppearances: false }));
}
