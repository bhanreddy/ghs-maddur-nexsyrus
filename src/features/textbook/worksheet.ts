import QRCode from 'qrcode';
import type { PublishedPage } from './client';

const prefix = 'NEXMAXX:PAGE:1:';
export function readPageQR(data: string) {
  return /^NEXMAXX:PAGE:1:([A-Z0-9][A-Z0-9-]{3,31})$/.exec(data)?.[1] ?? null;
}
export function pageMatrix(code: string) {
  if (!readPageQR(prefix+code)) throw new Error('Invalid page code.');
  return QRCode.create(prefix+code,{errorCorrectionLevel:'M'}).modules;
}
export function cardMatrix(letter:'A'|'B'|'C'|'D') {
  return QRCode.create('NEXMAXX:VOTE:1:'+letter,{errorCorrectionLevel:'M'}).modules;
}
export function cards() {
  return `<!doctype html><html><head><title>NEXMAXX vote cards</title>
  <style>@page{size:A4;margin:12mm}body{margin:0}div{border:1px dashed #666;width:88mm;height:125mm;display:inline-flex;
  flex-direction:column;align-items:center;justify-content:space-evenly;font:700 80pt sans-serif}svg{width:60mm;height:60mm}</style>
  </head><body>${(['A','B','C','D'] as const).map(c=>`<div>${c}${svg(cardMatrix(c))}</div>`).join('')}</body></html>`;
}
function svg({size,data}:ReturnType<typeof pageMatrix>) {
  const path: string[] = [];
  data.forEach((black,i) => {
    if (black) path.push(`M${i%size+4} ${Math.floor(i/size)+4}h1v1h-1z`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="124" height="124" viewBox="0 0 ${size+8} ${size+8}" shape-rendering="crispEdges"><path d="${path.join('')}"/></svg>`;
}
const escape = (s: string) => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export function worksheet(pages: PublishedPage[], problem?: [number,number]) {
  const title = pages[0].book.title.replace(/^NEXMAXX\s*[•·:–-]?\s*/i,'');
  return `<!doctype html><html><head><meta charset="utf-8"><title>NEXMAXX · Classroom worksheet</title>
    <style>@page{size:A4;margin:16mm}body{font:16px sans-serif;color:#162344}
    article{break-inside:avoid;border-top:2px solid #162344;padding:14px 0;margin-bottom:18px}
    h1{font-size:22px;margin:0 0 7px}header{font-size:14px;margin-bottom:18px;color:#3c5067}h2{font-size:19px}aside{float:right;text-align:center}strong{display:block;letter-spacing:2px}
    section{clear:both;display:flex;border:1px solid #777}section div{width:50%;padding:10px;height:186px;text-align:center}
    section div+div{border-left:1px solid #777}b{font-size:24px;display:block;margin:22px 0}</style></head>
    <body><h1>NEXMAXX &nbsp; / &nbsp; ${escape(title)}</h1>
    <header>Name ________________________________ &nbsp;&nbsp; Date ________________</header>${pages.map(page =>
      `<article><aside>${svg(pageMatrix(page.page.code))}<strong>${page.page.code}</strong></aside>
      <h2>Page ${escape(page.page.displayNumber)} · ${escape(page.lesson.title)}</h2>
      ${page.activities.map(activity => {
        const model = activity.interactive;
        const question = model && (problem ?? [model.minuend,model.subtrahend]);
        return `<p>${escape(activity.title)}</p>${question ?
          `<b>${question[0]} − ${question[1]} = ______</b><p>Draw the blocks. Show the exchange if needed.</p>
          <section><div>Tens</div><div>Ones</div></section>` : '<p>Show your work here.</p>'}`;
      }).join('')}</article>`).join('')}</body></html>`;
}
