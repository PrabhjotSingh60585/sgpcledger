import JSZip from 'jszip';

export async function spreadsheetCompatibility(file: File): Promise<string | null> {
  const fallback = 'This workbook is available in read-only preview. Use Excel to preserve its advanced features.';
  if (/\.(csv|tsv)$/i.test(file.name)) return null;
  if (!/\.xlsx$/i.test(file.name)) return fallback;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const entries = Object.keys(zip.files);
  if (entries.some(path => /(?:vbaProject|externalLinks|connections|queryTables|drawings|charts|pivot|embeddings|activeX|customXml|slicer|tables\/|calcChain|_xmlsignatures)/i.test(path))) return fallback;
  for (const path of entries.filter(path => /(?:xl\/workbook\.xml|xl\/worksheets\/sheet\d+\.xml|\.rels)$/i.test(path))) {
    const xml = await zip.file(path)!.async('string');
    if (/<(?:\w+:)?(?:sheetProtection|workbookProtection|extLst|definedName|legacyDrawing)\b|TargetMode\s*=\s*["']External|\bstate=["'](?:hidden|veryHidden)|\bhidden=["'](?:1|true)|\b(?:WEBSERVICE|HYPERLINK|RTD|DDE)\s*\(/i.test(xml)) return fallback;
  }
  return null;
}
