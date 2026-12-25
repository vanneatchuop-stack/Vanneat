import {pack,call,hook,login,sign,now,sent,state,env,ok,summary} from './common.mjs';
const good=login(42),pdf='%PDF-1.7 x',rep=(o,l=good,b=pdf)=>{const[h,body]=pack({id:'r1',title:'T',date:'2026-12-25',...o},b);return call('/api/report',{'x-init-data':l,...h},body)};
const setup=async(l=good)=>(await call('/api/setup',{'x-init-data':l})).json();
let r,n,j,s;const dm=(id,text)=>hook({message:{chat:{id,type:'private'},from:{id},text}});
// before anyone owns the bot
ok('locked until claimed',(await rep({})).status===403&&(await call('/api/setup',{'x-init-data':good})).status===403&&sent.length===0);
await dm(42,'/start');ok('no owner yet: explained, no button',!sent.at(-1).reply_markup&&sent.at(-1).text.includes('no owner yet'));
await hook({my_chat_member:{chat:{id:-900,type:'group',title:'Early'},from:{id:42},new_chat_member:{status:'member'}}});ok('no groups before an owner',(await env.dir.groups()).length===0);
await env.dir.setGroup('-801','Old mine');await env.dir.setGroup('-802','Old other');state.members={'-801':{42:'member'},'-802':{43:'member'}};
await dm(43,'/start own-wrong');await dm(43,'/start own-');ok('wrong code',(await env.dir.owner())===undefined);
await dm(42,'/start own-code1');ok('owner claimed',(await env.dir.owner())===42&&sent.at(-1).text.includes('now the owner')&&!!sent.at(-1).reply_markup);
ok('older groups: only the owner\'s stay',JSON.stringify(await env.dir.groups())==='[{"id":"-801","title":"Old mine"}]');await env.dir.removeGroup('-801');
await dm(43,'/start own-code1');ok('code works once',(await env.dir.owner())===42&&sent.at(-1).text.includes('request was sent'));
await dm(42,'/start own-code1');ok('owner reopening the link',!!sent.at(-1).reply_markup);
{const old=env.OWNER_CODE;delete env.OWNER_CODE;await dm(43,'/start own-undefined');ok('no code set',(await env.dir.owner())===42);env.OWNER_CODE=old}
r=await rep({title:'a/b: ខ្មែរ',number:'001'});ok('report to own chat',r.status===200&&sent.at(-1).chat==='42',sent.at(-1).name);
ok('no login',(await call('/api/report',{},pdf)).status===401&&(await call('/api/setup',{})).status===401);
ok('tampered',(await rep({},good.replace('Test','Tesx'))).status===401);
ok('other bot token',(await rep({},sign({auth_date:now,user:'{"id":42}'},'2:x'))).status===401);
ok('expired',(await rep({},sign({auth_date:now-90000,user:'{"id":42}'}))).status===401);
ok('not a pdf',(await rep({},good,'hello')).status===400);ok('no details',(await call('/api/report',{'x-init-data':good},pdf)).status===400);{const[h,b]=pack('{bad');ok('bad details',(await call('/api/report',{'x-init-data':good,...h},b)).status===400)}{const[h,b]=pack({id:'r',title:'x'.repeat(1100000)});ok('huge details',(await call('/api/report',{'x-init-data':good,...h},b)).status===413)}
ok('too large',(await rep({},good,new Uint8Array(21*1024*1024))).status===413);
await dm(42,'/start');ok('/start button',sent.at(-1).reply_markup.inline_keyboard[0][0].web_app.url==='https://bot.example/');
ok('webhook wrong secret',(await hook({},'x')).status===403);ok('unknown update',(await hook({})).status===200);
// groups
const G={id:-100,type:'supergroup',title:'Site A'},member=(chat,status)=>hook({my_chat_member:{chat,from:{id:42},new_chat_member:{status}}});
state.members={'-100':{42:'member',43:'left'},'-200':{42:'restricted'},'-300':{42:'error'}};
await member(G,'member');await member({id:-200,type:'group',title:'Alpha'},'administrator');await member({id:-300,type:'group',title:'Hidden'},'member');await member({id:-400,type:'channel',title:'Chan'},'administrator');await member({id:9,type:'private'},'member');
s=await setup();ok('only the user\'s groups, sorted',JSON.stringify(s.groups.map(g=>g.title))==='["Alpha","Site A"]'&&s.bot==='Test_bot',JSON.stringify(s));
ok('stranger refused',(await call('/api/setup',{'x-init-data':login(43)})).status===403);
n=sent.length;await hook({message:{chat:{...G,title:'Site A2'},from:{id:42},text:'/start@Test_bot true'}});ok('group told how to use it',sent.length===n+1&&sent.at(-1).chat_id===-100&&sent.at(-1).reply_markup.inline_keyboard[0][0].url==='https://t.me/Test_bot');
n=sent.length;await hook({message:{chat:G,from:{id:44},text:'hello'}});ok('quiet in groups, title follows',sent.length===n&&(await setup()).groups[1].title==='Site A');
n=sent.length;r=await rep({group:'-100',number:'A-009',id:'g1'});j=await r.json();ok('posted to both',j.posted===true&&j.last==='A-009'&&sent.length===n+2&&sent.at(-1).chat_id==='-100'&&/^FILE\d+$/.test(sent.at(-1).document)&&sent.at(-1).caption==='T\nA-009');
n=sent.length;ok('stranger cannot post',(await rep({group:'-100'},login(43))).status===403&&sent.length===n);ok('unknown group',(await rep({group:'-999'})).status===410);
state.members['-100'][44]='member';ok('in the group but not added: refused',(await rep({group:'-100',id:'nope'},login(44))).status===403);await env.dir.addMember(44,null);r=await rep({group:'-100',number:'A-009',id:'g2'},login(44));ok('number taken in group',r.status===409&&(await r.json()).last==='A-009'&&sent.length===n);
ok('correction keeps its number',(await rep({group:'-100',number:'A-009',id:'g1'})).status===200);
await rep({group:'-100',number:'A-010',id:'g3'});await rep({group:'-100',number:'A-009',id:'g1'});ok('correction does not turn the count back',(await setup()).groups[1].last==='A-010');
ok('own count is separate',(await setup()).last==='001'&&(await setup(login(44))).last==='');ok('no number is fine',(await rep({id:'x'})).status===200);
state.fail=x=>x.chat_id==='-100';r=await rep({group:'-100',number:'A-011',id:'g4'});ok('group refuses, own chat still gets it',r.status===200&&(await r.json()).posted===false);
state.fail=()=>true;r=await rep({group:'-100',number:'A-012',id:'g5'});state.fail=null;ok('own chat refuses',r.status===502);ok('retry after failure',(await rep({group:'-100',number:'A-012',id:'g5'})).status===200);
await hook({message:{chat:{id:-200,type:'group',title:'Alpha'},migrate_to_chat_id:-1002}});state.members['-1002']={42:'member'};await rep({group:'-1002',number:'5',id:'m'});s=await setup();ok('group upgrade',s.groups.length===2&&s.groups[0].id==='-1002');
await hook({message:{chat:{id:-100,type:'group',title:'Site A'},migrate_to_chat_id:-1001}});state.members['-1001']={42:'member'};s=await setup();ok('upgrade keeps numbers',s.groups.find(g=>g.id==='-1001').last==='A-012'&&(await rep({group:'-1001',number:'A-010',id:'zz'})).status===409);
await member({id:-1001,type:'supergroup',title:'Site A'},'left');ok('removed from group',(await setup()).groups.length===1);
// team rules
state.members['-500']={43:'creator',45:'member'};await hook({my_chat_member:{chat:{id:-500,type:'group',title:'Theirs'},from:{id:43},new_chat_member:{status:'administrator'}}});
await hook({message:{chat:{id:-500,type:'group',title:'Theirs'},from:{id:43},text:'/start'}});ok('others cannot connect a group',!(await env.dir.hasGroup('-500'))&&sent.at(-1).text.includes("Only the bot's owner")&&(await call('/api/setup',{'x-init-data':login(43)})).status===403);
n=sent.length;await hook({message:{chat:{id:-500,type:'group',title:'Theirs'},from:{id:43},text:'hi'}});await hook({message:{chat:{id:-500,type:'group',title:'Theirs'},migrate_to_chat_id:-501}});ok('unconnected group stays out',sent.length===n&&!(await env.dir.hasGroup('-501')));
await hook({message:{chat:{id:-500,type:'group',title:'Theirs'},from:{id:42},text:'/start'}});ok('group told who decides',sent.at(-1).text.includes('owner decides'));ok('connecting a group lets nobody in',(await call('/api/setup',{'x-init-data':login(45)})).status===403);await env.dir.addMember(45,null);s=await setup(login(45));ok('added member sees their group',s.groups.length===1&&s.owner===false&&(await setup()).owner===true);
await dm(45,'hello');ok('member gets the button',!!sent.at(-1).reply_markup);
state.members['-500'][45]='left';ok('left the group: own chat only',(await rep({id:'u45'},login(45))).status===200&&(await rep({id:'u46',group:'-500'},login(45))).status===410);await env.dir.removeMember((await env.dir.members()).find(m=>m.userId===45).id);ok('removing ends access',(await rep({id:'u45'},login(45))).status===403);
await dm(43,'/start own-code1');env.OWNER_CODE='code2';await dm(46,'/start own-code2');ok('new code hands over',(await env.dir.owner())===46);
// history
{const H=(p,b,l=good)=>call('/api/history'+p,{'x-init-data':l},JSON.stringify(b??{}));const L=async(b,l)=>(await H('',b,l)).json();
state.members={'-1':{42:'member',50:'member',51:'member'},'-2':{52:'member'}};for(const g of await env.dir.groups())await env.dir.removeGroup(g.id);await env.dir.setGroup('-1','Team');await env.dir.setGroup('-2','Other');
for(const i of [50,51,52])await env.dir.addMember(i,null);const me=login(50),mate=login(51),out=login(52);const before=(await L({},me)).reports.length;
await rep({id:'h1',title:'Mine',number:'H-1',group:'-1',author:'Dara',details:{title:'Fake',id:'x',location:'A',photos:[{caption:'c'}]}},me,'%PDF-one');await new Promise(r=>setTimeout(r,3));await rep({id:'h2',title:'Private',number:'9'},me,'%PDF-two');
let a=await L({},me),b=await L({},mate),c=await L({},out);
ok('own list newest first',before===0&&a.reports.map(x=>x.id).join()==='h2,h1'&&a.reports[1].mine&&a.reports[1].group==='Team'&&a.reports[1].author==='Dara'&&a.reports[0].author==='Test'&&a.more===false);
ok('team sees only what was posted',b.reports.map(x=>x.id).join()==='h1'&&b.reports[0].mine===false);ok('other group sees nothing',c.reports.length===0);
ok('others are refused',(await H('/details',{id:'h2'},mate)).status===404&&(await H('/pdf',{id:'h1'},out)).status===404&&(await H('/send',{id:'h1'},out)).status===404&&(await H('',{},login(99))).status===403&&(await H('/details',{id:'zz'},me)).status===404&&(await call('/api/history/pdf',{'x-init-data':me},'junk')).status===404);
const d=await(await H('/details',{id:'h1'},mate)).json();ok('details',d.title==='Mine'&&d.group==='-1'&&d.location==='A'&&d.photos[0].caption==='c'&&!('file_id' in d));
ok('pdf comes back',(await(await H('/pdf',{id:'h1'},mate)).text())==='%PDF-one');
n=sent.length;await H('/send',{id:'h1'},mate);ok('send again goes to who asked',sent.length===n+1&&sent.at(-1).chat_id===51&&sent.at(-1).caption==='Mine\nH-1');
n=sent.length;ok('only the author can change it',(await rep({id:'h1',title:'Hijack',group:'-1',number:'H-1'},mate)).status===400&&sent.length===n);
await rep({id:'h1',title:'Mine 2',number:'H-1',group:'-1'},me,'%PDF-new');a=await L({},me);ok('a correction replaces the old one',a.reports.length===2&&a.reports[0].title==='Mine 2'&&(await(await H('/pdf',{id:'h1'},me)).text())==='%PDF-new');
state.fail=x=>x.chat_id==='-1';await rep({id:'h3',title:'Not posted',group:'-1',number:'H-3'},me);state.fail=null;ok('failed post is not shown to the team',(await L({},mate)).reports.length===1);
await hook({message:{chat:{id:-1,type:'group',title:'Team'},migrate_to_chat_id:-11}});state.members['-11']={51:'member'};ok('history follows a group upgrade',(await L({},mate)).reports.length===1);
state.members['-11'][50]='member';for(let i=0;i<35;i++){await env.dir.saveReport({id:'p'+i,userId:50,group:'',number:'',title:'p',date:'',author:'',fileId:'f',details:'{}'});await new Promise(r=>setTimeout(r,2))}
a=await L({},me);b=await L({before:a.reports.at(-1).sentAt},me);ok('pages',a.reports.length===30&&a.more&&b.reports.length===8&&!b.more&&new Set([...a.reports,...b.reports].map(x=>x.id)).size===38);
state.files={};ok('file gone',(await H('/pdf',{id:'h1'},me)).status===502)}
{const P=(b,l=good)=>call('/api/place',{'x-init-data':l},typeof b==='string'?b:JSON.stringify(b)),own=await env.dir.owner(),me=login(own);
let p=await P({lat:11.562104,lon:104.916049},me);ok('place name',(await p.json()).name==='Street 12, Sangkat Chraoy Chongvar Ti Muoy, Khan Chraoy Chongvar, Phnom Penh');
ok('only a rounded position leaves',state.asked[0].includes('lat=11.5621&lon=104.9160')&&!/Test|User|init|fake|"?42/.test(state.asked.join().replace(/accept-language/,'')),state.asked.join(' '));
ok('khmer place',(await(await P({lat:11.5,lon:104.9,language:'km'},me)).json()).name.startsWith('ភូមិព្រៃទា, '));
state.asked=null;const codes=[];for(const b of ['',{},{lat:'x',lon:1},{lat:91,lon:0},{lat:0,lon:181},{lat:null},'[]'])codes.push((await P(b,me)).status);ok('bad positions',codes.every(c=>c===400)&&!state.asked,codes.join());
state.map='sea';ok('nameless place',(await(await P({lat:5,lon:90},me)).json()).name==='');state.map='down';ok('map service down',(await P({lat:5,lon:90},me)).status===502);state.map=null;state.asked=null;
ok('stranger cannot look up places',(await P({lat:11.5,lon:104.9},login(987654))).status===403&&!state.asked)}
{const own=await env.dir.owner(),me=login(own),as=(id,username,first='Dara')=>sign({auth_date:now,user:JSON.stringify({id,first_name:first,last_name:'Sok',username})});
const M=(p,b,l=me)=>call('/api/members'+p,{'x-init-data':l},JSON.stringify(b??{})),list=async()=>(await(await M('')).json()).members,on=async l=>(await call('/api/setup',{'x-init-data':l})).status,only=async()=>{for(const m of await env.dir.members())await env.dir.removeMember(m.id)};
ok('members: owner only',(await M('',{},login(51))).status===404&&(await M('/add',{who:'777777'},login(51))).status===404&&(await M('',{},login(987654))).status===403&&!(await env.dir.members()).some(m=>m.userId===777777));await only();
const bad=[];for(const w of ['','   ','@','ab','+85512345678','85512345678','012345678','@dara-sok','សុខ','1234','https://example.com/dara',null,{},'x'.repeat(40),"a' OR 1=1"])bad.push((await M('/add',{who:w})).status);ok('bad names refused',bad.every(x=>x===400)&&!(await list()).length,bad.join());
r=await M('/add',{who:' @Dara_Sok '});ok('add by username',r.status===200&&(await r.json()).members[0].username==='dara_sok'&&(await list())[0].userId===null);
ok('twice refused',(await M('/add',{who:'https://t.me/dara_sok'})).status===409&&(await M('/add',{who:'dara_sok'})).status===409&&(await list()).length===1);
ok('others still refused',await on(as(7001,'dara_so'))===403&&await on(as(7001))===403);
ok('gets in by username',await on(as(7000000002,'DARA_sok'))===200);let m=(await list())[0];ok('name is learned',m.name==='Dara Sok'&&m.userId===7000000002);
ok('username passed to someone else is no way in',await on(as(7003,'dara_sok'))===403);ok('changed username keeps access',await on(as(7000000002,'dara_new'))===200&&(await list())[0].username==='dara_new');ok('no username keeps access',await on(as(7000000002))===200);
n=sent.length;r=await M('/add',{who:'8123456789'});ok('add by ID, person is told',r.status===200&&sent.length===n+1&&sent.at(-1).chat_id===8123456789&&!!sent.at(-1).reply_markup&&await on(login(8123456789))===200);
state.fail=()=>true;r=await M('/add',{who:'8123456790'});state.fail=null;ok('person has not started the bot',r.status===200);
await M('/add',{who:'@twice_user'});await M('/add',{who:'7100'+'01'});ok('added by both, one entry',await on(as(710001,'twice_user'))===200&&(await list()).filter(x=>x.userId===710001||x.username==='twice_user').length===1);
m=(await list()).find(x=>x.userId===710001);r=await M('/remove',{id:m.id});ok('remove',!(await r.json()).members.some(x=>x.id===m.id)&&await on(as(710001,'twice_user'))===403);ok('remove nonsense',(await M('/remove',{id:'x'})).status===200&&(await list()).length===3);
await hook({message:{chat:{id:7009,type:'private'},from:{id:7009,first_name:'<b>'},text:'/start'}});{const asks=()=>sent.slice(n).filter(x=>x.chat_id===own&&x.reply_markup?.inline_keyboard[0][0].callback_data),start=(id,o={})=>hook({message:{chat:{id,type:'private'},from:{id,first_name:'Vuthy',last_name:'Kim',...o},text:'/start'}}),tap=(data,from=own)=>hook({callback_query:{id:'cb1',from:{id:from},data,message:{chat:{id:own},message_id:5,text:'Vuthy Kim wants'}}});
ok('name is sent as plain text',sent.at(-1).text.includes('request was sent')&&sent.at(-2).text.startsWith('<b> wants')&&!sent.at(-2).parse_mode);
n=sent.length;await start(7200000001,{username:'Vuthy_K'});let a=asks();ok('owner is asked',a.length===1&&a[0].text.includes('Vuthy Kim wants to use')&&a[0].text.includes('@Vuthy_K  |  ID 7200000001')&&a[0].reply_markup.inline_keyboard[0].map(b=>b.callback_data).join()==='approve:7200000001,reject:7200000001');ok('person is told',sent.at(-1).chat_id===7200000001&&sent.at(-1).text.includes('request was sent')&&!sent.at(-1).reply_markup);
await start(7200000001);await start(7200000001);ok('one alert only',asks().length===1&&sent.at(-1).text.includes('request was sent'));
n=sent.length;await tap('approve:7200000001',7200000001);await tap('approve:7200000001',51);ok('only the owner can approve',await on(as(7200000001))===403&&sent.slice(n).every(x=>x.method==='answerCallbackQuery'));
n=sent.length;await tap('approve:7200000001');let q=sent.slice(n);ok('approved: let in, told, alert updated',await on(as(7200000001,'vuthy_k','Vuthy'))===200&&q[0].chat_id===7200000001&&!!q[0].reply_markup&&q[1].method==='editMessageText'&&q[1].message_id===5&&q[1].text.includes('Approved')&&!q[1].reply_markup&&q[2].method==='answerCallbackQuery'&&q[2].callback_query_id==='cb1');
n=sent.length;await tap('approve:7200000001');ok('double tap: told once',!sent.slice(n).some(x=>x.chat_id===7200000001));ok('no copy in the list',(await list()).filter(x=>x.userId===7200000001).length===1);
n=sent.length;await start(7300);await tap('reject:7300');q=sent.slice(n);ok('rejected: told, alert updated',q.some(x=>x.chat_id===7300&&x.text.includes('team members only'))&&q.some(x=>x.method==='editMessageText'&&x.text.includes('Rejected'))&&await on(as(7300))===403);
n=sent.length;await start(7300);ok('rejected person cannot ask again',!asks().length&&sent.at(-1).text.includes('team members only'));await M('/add',{who:'73000'});await start(7300,{});
await tap('approve:7300');ok('mind changed on an old alert',await on(as(7300))===200);await tap('reject:7300');ok('reject after approve takes access away',await on(as(7300))===403);
n=sent.length;await start(74000);await M('/add',{who:'74000'});ok('added by hand while waiting',await on(as(74000))===200);await env.dir.removeMember((await list()).find(x=>x.userId===74000).id);n=sent.length;await start(74000);ok('removed person has to ask again',asks().length===1);
const real=Date.now;Date.now=()=>real()+25*36e5;n=sent.length;await start(74000);Date.now=real;ok('reminder after a day',asks().length===1);
state.fail=x=>x.chat_id===own;await start(7500);state.fail=null;n=sent.length;await start(7500);ok('alert that failed is sent next time',asks().length===1);
state.fail=x=>x.method==='editMessageText'||x.chat_id===7500;await tap('approve:7500');state.fail=null;ok('approval counts even if messages fail',await on(as(7500))===200&&sent.at(-1).method==='answerCallbackQuery');
n=sent.length;for(const d of ['approve:','approve:1x','drop:5',undefined,'approve:-5'])await tap(d);ok('junk buttons ignored',sent.slice(n).every(x=>x.method==='answerCallbackQuery'));
ok('webhook still needs the secret',(await hook({callback_query:{id:'x',from:{id:own},data:'approve:7300',message:{chat:{id:own}}}},'bad')).status===403&&await on(as(7300))===403);}
await hook({message:{chat:{id:8123456789,type:'private'},from:{id:8123456789,first_name:'A'},text:'/start'}});ok('member gets the button in chat',!!sent.at(-1).reply_markup);
await M('/add',{who:'@chat_first'});await hook({message:{chat:{id:7011,type:'private'},from:{id:7011,first_name:'Chat',username:'Chat_First'},text:'/start'}});ok('first use in the chat counts too',!!sent.at(-1).reply_markup&&(await list()).some(x=>x.userId===7011&&x.name==='Chat'));}
{const own=login(await env.dir.owner()),nm=async o=>{await rep({number:'',date:'',...o},own);return sent.filter(x=>x.name).at(-1).name};
ok('file name ending',await nm({id:'s1',title:'Rebar',number:'77-1',date:'2026-12-25',suffix:'_CVN'})==='2026-12-25 Rebar 77-1_CVN.pdf');ok('ending as a word',await nm({id:'s2',title:'Rebar',suffix:' ខ្មែរ rev 2 '})==='Rebar ខ្មែរ rev 2.pdf');ok('no ending',await nm({id:'s3',title:'Rebar'})==='Rebar.pdf');
ok('long title keeps the ending',await nm({id:'s4',title:'x'.repeat(200),suffix:'-A'})==='x'.repeat(200)+'-A.pdf');ok('unsafe ending',await nm({id:'s5',title:'Rebar',suffix:'/../a:b'})==='Rebar .. a b.pdf'||/^[^\/:*?"<>|]+$/.test(sent.filter(x=>x.name).at(-1).name));}
ok('GET api',(await (await import('./common.mjs')).worker.fetch(new Request('https://b/api/setup'),env)).status===404);
// Date, project, title, number
{const own=login(await env.dir.owner()),nm=async o=>{await rep({date:'2026-12-25',...o},own);return sent.filter(x=>x.name).at(-1).name};
ok('file name order',await nm({id:'n1',title:'Concrete Strength Test 28Days 27F',project:'Riverside Tower',number:'901'})==='2026-12-25 Riverside Tower Concrete Strength Test 28Days 27F 901.pdf',sent.filter(x=>x.name).at(-1).name);
const long=await nm({id:'n2',title:'ក'.repeat(200),project:'គម្រោង',number:'902',suffix:'_CVN'});ok('long Khmer title keeps the number and fits a phone',long.endsWith('ក 902_CVN.pdf')&&Buffer.byteLength(long)<=255&&!long.includes('\ufffd'),Buffer.byteLength(long));
ok('no number, no project',await nm({id:'n3',title:'Visit',number:''})==='2026-12-25 Visit.pdf')}
// Saved projects
{const own=login(await env.dir.owner()),J=(o={})=>JSON.stringify(o),Q=(p,o,h=own)=>call('/api/projects'+p,{'x-init-data':h},J(o)),L=async h=>(await(await Q('',{},h)).json()).projects;const png='iVBORw0KGgo'+'A'.repeat(33);
for(const u of [8101,8102])await env.dir.addMember(u,null);const a=login(8101,'Ann'),c=login(8102,'Ben');state.members['-100']={...state.members['-100'],8101:'member'};await env.dir.setGroup('-100','Site team');
ok('projects: strangers kept out',(await Q('',{},login(8999))).status===403&&(await Q('/save',{name:'X'},login(8999))).status===403);ok('projects: empty at first',(await L(own)).length===0);
r=await Q('/save',{name:'  Riverside   Tower ',location:'Phnom Penh',group:'-100',logos:[png,png+'BB']},a);let l=(await r.json()).projects;ok('project saved, name tidied',r.status===200&&l.length===1&&l[0].name==='Riverside Tower'&&l[0].group==='Site team'&&l[0].mine===true);
const id=l[0].id;l=await L(c);ok('everyone sees it, but not a group they are not in',l.length===1&&l[0].group===''&&l[0].mine===false,J(l));
let o=await(await Q('/open',{id},a)).json();ok('opens with logos in order',o.name==='Riverside Tower'&&o.location==='Phnom Penh'&&o.group==='-100'&&J(o.logos)===J([png,png+'BB']));o=await(await Q('/open',{id},c)).json();ok('group id is not told either',o.group===''&&o.logos.length===2);
ok('others cannot change it',(await Q('/save',{name:'riverside tower',location:'Hacked'},c)).status===409&&(await Q('/remove',{id},c)).status===409&&(await(await Q('/open',{id},a)).json()).location==='Phnom Penh');
ok('its author can, without a second entry',(l=(await(await Q('/save',{name:'RIVERSIDE Tower',location:'Kandal',group:'',logos:[]},a)).json()).projects).length===1&&l[0].name==='RIVERSIDE Tower'&&l[0].location==='Kandal'&&l[0].id===id);ok('old logos are gone',(await(await Q('/open',{id},a)).json()).logos.length===0);
ok('the owner can too',(await Q('/save',{name:'RIVERSIDE Tower',location:'Takeo',logos:[png]},own)).status===200&&(await L(a))[0].mine===true&&(await L(a))[0].location==='Takeo');
ok('khmer name',(await(await Q('/save',{name:'គម្រោងសាងសង់'},c)).json()).projects.some(p=>p.name==='គម្រោងសាងសង់'&&p.mine));
ok('not in that group',(await Q('/save',{name:'Y',group:'-100'},c)).status===410);
const bad=[{},{name:' '},{name:'Z',logos:'x'},{name:'Z',logos:[png,png,png,png]},{name:'Z',logos:['<svg>']},{name:'Z',logos:[5]},{name:'Z',logos:[png+'"']},{name:'Z',logos:['iVBORw0KGgo'+'A'.repeat(2e6)]}];const st=[];for(const x of bad)st.push((await Q('/save',x)).status);ok('bad projects refused',st.every(s=>s===400),J(st));ok('nothing left of them',(await L(own)).length===2);
ok('unknown project',(await Q('/open',{id:999})).status===404&&(await Q('/open',{id:'x'})).status===404);
await Q('/save',{name:'Moves',group:'-100'},a);await hook({message:{chat:{id:-100,type:'group',title:'Site team'},from:{id:8101},migrate_to_chat_id:-10099}});state.members['-10099']={8101:'member'};ok('follows a group that moved',(await(await Q('/open',{id:(await L(a)).find(p=>p.name==='Moves').id},a)).json()).group==='-10099');
ok('removed',(await(await Q('/remove',{id},a)).json()).projects.every(p=>p.id!==id)&&(await Q('/open',{id},a)).status===404);ok('removing it again is fine',(await Q('/remove',{id},a)).status===200)}
summary();
