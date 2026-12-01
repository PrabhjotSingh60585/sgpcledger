import { indexSearchText, searchScore } from './sgpc-search';

export type WorkbookHit = { id: string; label: string; cell: string; open: () => void };
type Entry = WorkbookHit & { words: string[] };
let owner = '';
let entries: Entry[] = [];

export function releasePreviewIndex() {
  owner = '';
  entries = [];
}

export function indexPreviewSheet(uid: string, filename: string, sheets: {
  name:string; rows:string[][]; firstRow:number; firstColumn:number;
}[], select: (sheet:number, row:number, column:number) => void) {
  releasePreviewIndex();
  if (!uid) return;
  owner = uid;
  for (const [sheetIndex,sheet] of sheets.entries()) {
    const prefix = indexSearchText(filename,sheet.name);
    sheet.rows.forEach((row,r) => row.forEach((value,c) => {
      if (!value || entries.length >= 50000) return;
      let n = sheet.firstColumn + c + 1;
      let letters = '';
      while (n) { n--; letters = String.fromCharCode(65 + n % 26) + letters; n = Math.floor(n / 26); }
      const cell = sheet.name + ' / ' + letters + (sheet.firstRow + r + 1);
      entries.push({id:'preview:'+sheetIndex+':'+r+':'+c,label:filename,cell,
        words:[...prefix,...indexSearchText(cell,value)],open:() => select(sheetIndex,r,c)});
    }));
  }
}

export function searchPreviewSheet(uid: string | undefined, query: string[]) {
  if (!uid || uid !== owner || !query.length) return [];
  return entries.flatMap(entry => {
    const score = searchScore(query,entry.words);
    return score ? [{entry,score}] : [];
  }).sort((a,b) => b.score - a.score).slice(0,60).map(hit => hit.entry);
}
