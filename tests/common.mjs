import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {chromium} from 'playwright-core';
import {Directory} from './project/app/server/directory.js';
export const worker=(await import('./project/app/server/index.js')).default;
// The files of the guides. state.missing: those that are not there. state.version changes when they do.
const GUIDES={'/guide/guide.jpg':'GUIDE','/guide/report.jpg':'REPORT','/guide/steps.jpg':'STEPS','/guide/film.mp4':'FILM','/guide/film.jpg':'SMALL','/guide/film-guide.mp4':'LONG FILM','/guide/film-guide.jpg':'SMALL TOO'};
// kept: what the server's storage already has. The list of new reports each day is switched off, unless a check is about that.
export function makeEnv(kept={evening:null}){const m=new Map(Object.entries(kept));const storage={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>void m.set(k,structuredClone(v)),delete:async k=>m.delete(k),list:async({prefix})=>new Map([...m].filter(([k])=>k.startsWith(prefix)).sort(([a],[b])=>a<b?-1:1)),setAlarm:async at=>void(state.alarm=at)};
 const db=new DatabaseSync(':memory:');storage.sql={exec(q,...b){const st=db.prepare(q);const rows=/^\s*SELECT/i.test(q)?st.all(...b).map(r=>({...r})):(st.run(...b),[]);return{toArray:()=>rows}}};const env={TELEGRAM_BOT_TOKEN:'1:fake',WEBHOOK_SECRET:'s',OWNER_CODE:'code1',DIRECTORY:{getByName:()=>dir},AI:{run:(model,input)=>ai.run(model,input)},ASSETS:{fetch:async(url,{method}={})=>{const path=new URL(url).pathname,found=GUIDES[path];return found&&![state.missing].flat().includes(path)?new Response(method==='HEAD'?null:found,{headers:{etag:state.version??'"1"'}}):new Response('',{status:404})}},m},dir=new Directory({storage,blockConcurrencyWhile:f=>f()},env);return Object.assign(env,{dir,db})}
// Everything that the server keeps, as text: its tables and its other values
export const keptBy=({db,m})=>JSON.stringify([...db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({name})=>[name,db.prepare(`SELECT * FROM "${name}"`).all()]),...m]);
// The AI: every question goes to ai.asked, and ai.answer(question) says what it answers, or throws. A photo is { bytes, language }, and
// texts to translate are { texts }, which get ai.english. ai.usage is how many tokens each question takes.
export const ai={asked:[],answer:()=>'A wall',english:({texts})=>JSON.stringify(texts.map(t=>'English '+t.length)),run:async(model,input)=>{const [{text},photo]=input.messages[0].content;const q=photo?{model,text,language:text.includes('Khmer')?'km':'en',bytes:Buffer.from(photo.image_url.url.split(',')[1],'base64')}:{model,text,texts:JSON.parse(text.split('\n\n').at(-1))};ai.asked.push(q);return{choices:[{message:{content:await ai[photo?'answer':'english'](q)}}],usage:ai.usage}}};
export const env=makeEnv();
export const sign=(o,tok='1:fake')=>{const s=Object.entries(o).map(([k,v])=>`${k}=${v}`).sort().join('\n');const k=createHmac('sha256','WebAppData').update(tok).digest();return new URLSearchParams({...o,hash:createHmac('sha256',k).update(s).digest('hex')}).toString()};
export const now=Math.floor(Date.now()/1000);
export const login=(id,first='Test')=>sign({auth_date:now,query_id:'q',signature:'abc',user:JSON.stringify({id,first_name:first,last_name:'User'})});
let fileNo=0;export const sent=[],state={fail:null,members:{},files:{}};
globalThis.fetch=async(u,o)=>{state.calls=(state.calls??0)+1;if(String(u).startsWith('https://nominatim')){const q=new URL(u).searchParams;state.asked=[String(u),JSON.stringify(o.headers)];if(state.map==='down')return new Response('busy',{status:429});if(state.map==='sea')return Response.json({error:'Unable to geocode'});
 return Response.json({address:q.get('accept-language').startsWith('km')?{hamlet:'ភូមិព្រៃទា',village:'សង្កាត់កាកាបទី២',state:'រាជធានីភ្នំពេញ',country:'កម្ពុជា'}:{tourism:'A shop',road:'Street 12',village:'Sangkat Chraoy Chongvar Ti Muoy',town:'Khan Chraoy Chongvar',city:'Phnom Penh',state:'Phnom Penh','ISO3166-2-lvl4':'KH-12',postcode:'120102',country:'Cambodia',country_code:'kh'}})}const m=String(u).split('/').pop();if(String(u).includes('/file/'))return new Response(state.files[m]);const isForm=o.body instanceof FormData;const b=isForm?Object.fromEntries(o.body):JSON.parse(o.body);
 if(m==='getFile')return Response.json(state.files[b.file_id]?{ok:true,result:{file_path:b.file_id}}:{ok:false,description:'gone'});
 if(m==='getMe')return Response.json({ok:true,result:{username:'Test_bot'}});
 if(m==='getChatMember'){const s=state.members[b.chat_id]?.[b.user_id];return Response.json(s==='error'?{ok:false,description:'no'}:{ok:true,result:s==='restricted'?{status:s,is_member:true}:{status:s??'left'}})}
 if(m==='sendChatAction'){(state.probed??=[]).push(b.chat_id);return Response.json(state.fail?.({method:m,...b})?{ok:false,description:'chat not found'}:{ok:true,result:true})}
 const rec={method:m,...b},file=b.document?.name?b.document:b.photo??b.video??b.file;if(m==='sendMediaGroup'){const media=JSON.parse(b.media);Object.assign(rec,{chat_id:Number(b.chat_id),media,text:media[0].caption,pages:await Promise.all(media.map(p=>b[p.media.replace('attach://','')].text()))})}else if(isForm){rec.name=file.name;rec.chat=b.chat_id;rec.buf=Buffer.from(await file.arrayBuffer());if(b.media)Object.assign(rec,JSON.parse(b.media));if(b.reply_markup)rec.reply_markup=JSON.parse(b.reply_markup);if(['sendPhoto','sendVideo'].includes(m))Object.assign(rec,{text:b.caption,chat_id:Number(b.chat_id)});if(b.thumbnail)rec.small=[b.thumbnail.name,await b.thumbnail.text()]}rec.message_id??=1000+sent.length;
 const no=state.fail?.(rec);if(no)return Response.json({ok:false,description:no===true?'chat not found':no});
 sent.push(rec);if(m==='savePreparedInlineMessage')return Response.json({ok:true,result:{id:'ready'+sent.length,expiration_date:now+600}});const isPdf=isForm&&!['sendPhoto','sendMediaGroup','sendVideo'].includes(m),fid=isPdf?'FILE'+(++fileNo):'FILE';if(isPdf)state.files[fid]=rec.buf;return Response.json({ok:true,result:{message_id:Number(rec.message_id),document:{file_id:fid},...(m==='sendVideo'&&{video:{file_id:isForm?`${file.name} ${rec.message_id}`:b.video}})}})};
export const call=(path,headers,body)=>worker.fetch(new Request('https://bot.example'+path,{method:'POST',headers,body}),env);
export const hook=(u,secret='s')=>call('/webhook',{'X-Telegram-Bot-Api-Secret-Token':secret},JSON.stringify(u));
// In these checks the folded parts of the form are open from the start, except after state.folded = true.
// Chrome sometimes does not start at all when many start together, so it gets a second try.
const start=chromium.launch.bind(chromium),launch=o=>start({timeout:20000,...o}).catch(()=>start({timeout:20000,...o}));chromium.launch=async o=>{const b=await launch(o),make=b.newContext.bind(b);b.newContext=async o=>{const c=await make(o);if(!state.folded)await c.addInitScript(()=>{try{localStorage.setItem('open-parts','["facts","more"]')}catch{}});return c};return b};
const checks=[];export const ok=(n,c,x='')=>{checks.push(c);console.log(c?'PASS':'FAIL',n,x)};
export const summary=()=>console.log(`${checks.filter(Boolean).length}/${checks.length}`);
// On the page: ticks only these groups, by name and in this order. And the names of the ticked ones, as listed.
export const tick=async(page,...names)=>{while(await page.locator('#groups :checked').count())await page.locator('#groups :checked').first().click();for(const n of names)await page.locator('#groups label',{hasText:n}).click()};
export const ticked=page=>page.locator('#groups label:has(:checked)').allTextContents();
// A page that can read PDFs. all.sh fetched pdf.js once, so this needs no internet.
export const pdfReader=async b=>{const page=await b.newPage();for(const path of ['pdf.min.js','pdf.worker.min.js'])await page.addScriptTag({path});return page};
export const pack=(info,pdf='%PDF-1.7 x')=>{const j=Buffer.from(typeof info==='string'?info:JSON.stringify(info));return[{'x-info-size':String(j.length)},Buffer.concat([j,Buffer.from(pdf)])]};
