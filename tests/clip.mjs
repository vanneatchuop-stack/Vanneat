import {chromium} from 'playwright-core';import {readFileSync} from 'node:fs';
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();await p.addScriptTag({content:readFileSync('raster.js','utf8')});
for(const f of['khmer','latin']){const d=readFileSync(`./project/app/public/fonts/google-sans-${f}.woff2`).toString('base64');await p.evaluate(async([d,f])=>{const x=new FontFace('Google Sans',`url(data:font/woff2;base64,${d})`,{weight:'400 700',unicodeRange:f==='khmer'?'U+1780-17FF,U+19E0-19FF,U+200C-200D,U+25CC':'U+0-FF'});document.fonts.add(await x.load())},[d,f])}
const bad=await p.evaluate(async()=>{const out=[];
 for(const text of ['ថ្ងៃទី២៥ ខែធ្នូ ឆ្នាំ២០២៦','ប្រឡាយបង្ហូរទឹក','ប៉ុស្តិ៍ ស្ត្រី ញ្ញូ ហ្គូ','ប្រឡាយបង្ហូរទឹក '.repeat(9).trim()])for(const size of [8,10,20])for(const bold of [false,true]){
  const {png,height}=await R.rasterText(text,{size,width:240,bold});
  const i=await createImageBitmap(new Blob([png]));const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);
  const ink=y=>x.getImageData(0,y,i.width,1).data.some((v,k)=>k%4===3&&v>0);
  if(ink(0)||ink(i.height-1))out.push([text.slice(0,16),size,bold,ink(0)?'top':'bottom']);
  if(Math.abs(i.height/height-4)>.2)out.push(['scale',i.height/height]);}
 return out});
console.log(bad.length?'CLIPPED '+JSON.stringify(bad):'no clipping');await b.close();
