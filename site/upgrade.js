/* V2 UI: calendar, accessible dialogs, graceful offline state and audit view. */
IC.audit='<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.8h6V4M9 10h6M9 14h6M9 18h3"/>';
const L=(fr,en,ar)=>({fr,en,ar}[lang]||fr);
I18N.fr.nav_events='Agenda'; I18N.en.nav_events='Events'; I18N.ar.nav_events='الرزنامة';
let offlineMode=false, eventFilter='upcoming', eventQuery='', dialogTrigger=null;
const originalHome=viewHome;
window.viewHome=()=>{
  const quick=`<div class="quicknav"><div class="wrap">
    <a href="#events">${ico('cal',28)}<div><b>${L('Agenda des événements','Event calendar','رزنامة الفعاليات')}</b><span>${L('Formations et rencontres','Training and meetings','التكوينات واللقاءات')}</span></div></a>
    <a href="#history">${ico('histoire',28)}<div><b>${L('50 ans de leadership','50 years of leadership','50 سنة من القيادة')}</b><span>1977–2027</span></div></a>
    <a href="#join">${ico('members',28)}<div><b>${L('Nous rejoindre','Join us','انضم إلينا')}</b><span>${L('Passez à l’action','Take action','كن فاعلاً')}</span></div></a>
  </div></div>`;
  return originalHome().replace('</section>', '</section>'+quick);
};
function eventRows(){
  const q=norm(eventQuery);
  return DB.posts.filter(p=>p.type==='event'&&(!q||norm(p.title+' '+p.cat+' '+p.location).includes(q))&&
    (eventFilter==='all'||(eventFilter==='upcoming'?isNext(p):!isNext(p))))
    .sort((a,b)=>eventFilter==='upcoming'?(a.eventDate||'').localeCompare(b.eventDate||''):(b.eventDate||'').localeCompare(a.eventDate||''));
}
function calendarCard(p,i){
  return postCard(p,i).replace('postCard reveal','postCard event-card reveal').replace('</div></article>',
    `<div class="event-links"><a class="btn btn-p btn-sm" href="#post-${slug(p.id)}">${L('Voir les détails','View details','التفاصيل')}</a>
    ${isNext(p)?`<button class="btn btn-ghost btn-sm" onclick="downloadEvent('${p.id}')">${ico('cal',16)} .ics</button>`:''}</div></div></article>`);
}
function drawEvents(){
  const list=eventRows(),g=$('#eventGrid');if(!g)return;
  g.innerHTML=list.length?list.map(calendarCard).join(''):`<div class="empty" style="grid-column:1/-1">${L('Aucun événement dans cette sélection.','No events in this selection.','لا توجد فعاليات في هذا الاختيار.')}</div>`;
  $('#eventCount').textContent=list.length;
  trWalk(g);$$('#eventGrid .reveal').forEach(e=>e.classList.add('in'));
}
function setEventFilter(v){
  eventFilter=v;$$('#eventFilters button').forEach(b=>{const on=b.dataset.filter===v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});drawEvents();
}
function viewEvents(){
  const labels=[['upcoming',L('À venir','Upcoming','القادمة')],['past',L('Archives','Past','السابقة')],['all',L('Tout','All','الكل')]];
  const list=eventRows();
  return subHero(L('Agenda','Event calendar','الرزنامة'),L('Les formations, réunions et actions de la JCI Jendouba.','Training, meetings and community projects.','تكوينات واجتماعات وأنشطة الغرفة الفتية بجندوبة.'))+
    `<section class="sec"><div class="wrap">
    <div class="eventTop"><div class="seg" id="eventFilters">${labels.map(([k,v])=>`<button type="button" data-filter="${k}" aria-pressed="${eventFilter===k}" class="${eventFilter===k?'on':''}" onclick="setEventFilter(this.dataset.filter)">${v}</button>`).join('')}</div>
    <label class="search">${ico('search',18)}<input type="search" value="${E(eventQuery)}" aria-label="${L('Rechercher un événement','Search events','البحث عن فعالية')}" placeholder="${L('Rechercher un événement','Search events','البحث عن فعالية')}" oninput="eventQuery=this.value;drawEvents()"></label></div>
    <p class="event-summary" aria-live="polite"><b id="eventCount">${list.length}</b> ${L('événements','events','فعاليات')}</p>
    <div class="grid3" id="eventGrid" style="margin-top:20px">${list.length?list.map(calendarCard).join(''):`<div class="empty" style="grid-column:1/-1">${L('Aucun événement dans cette sélection.','No events in this selection.','لا توجد فعاليات في هذا الاختيار.')}</div>`}</div></div></section>`+footer();
}
const icsEscape=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
function downloadEvent(id){
  const p=DB.posts.find(x=>x.id===id);if(!p||!p.eventDate)return;
  const d=p.eventDate.replace(/-/g,''),end=new Date(p.eventDate+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+1);
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//JCI Jendouba//Agenda//FR','BEGIN:VEVENT',
    'UID:'+p.id+'@jci-jendouba','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+end.toISOString().slice(0,10).replace(/-/g,''),
    'SUMMARY:'+icsEscape(dec(p.title)),'LOCATION:'+icsEscape(dec(p.location)),'DESCRIPTION:'+icsEscape(dec(p.body)),'END:VEVENT','END:VCALENDAR'];
  const url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='jci-evenement.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function viewPrivacy(){
  return subHero(L('Informations et confidentialité','Privacy information','معلومات الخصوصية'),L('Votre compte et vos données','Your account and data','حسابك وبياناتك'))+
  `<section class="sec"><div class="wrap privacy-copy"><h2>${L('Votre espace membre','Your member account','حساب العضوية')}</h2>
  <p>${L('Le site utilise votre nom, votre adresse email et les informations que vous fournissez pour gérer les demandes d’adhésion, les profils et les inscriptions aux événements.','The site uses your name, email address and submitted information to manage applications, profiles and event registrations.','يستخدم الموقع اسمك وبريدك والمعلومات المقدمة لإدارة طلبات العضوية والملفات والتسجيل في الفعاليات.')}</p>
  <h2>${L('Informations publiques','Public information','المعلومات العامة')}</h2>
  <p>${L('Les actualités, la galerie et le bureau sont publics. Les membres du bureau peuvent choisir si leur email ou téléphone apparaît sur leur carte publique. Les images téléversées dans la galerie et sur les profils utilisent actuellement un espace de stockage public.','News, gallery and board are public. Board members can choose whether their email or phone appears on their public card. Uploaded gallery and profile images currently use public storage.','الأخبار والمعرض والمكتب متاحة للجميع. يمكن لأعضاء المكتب اختيار عرض البريد والهاتف. الصور المرفوعة تستخدم حالياً مساحة تخزين عامة.')}</p>
  <h2>${L('Questions et corrections','Questions and corrections','الأسئلة والتصحيح')}</h2>
  <p>${L('Pour une question relative aux informations de votre compte, contactez le bureau à','For questions about your account information, contact the board at','للاستفسار عن بيانات حسابك، اتصل بالمكتب عبر')} <a href="mailto:jcijendouba1977@gmail.com">jcijendouba1977@gmail.com</a>.</p></div></section>`+footer();
}
const originalFooter=footer;
window.footer=()=>originalFooter().replace('<div><h5>Facebook</h5><span class="ft">JCI Jendouba</span></div>',
  `<div><h5>${L('Informations','Information','معلومات')}</h5><a href="#events">${L('Agenda','Events','الرزنامة')}</a><a href="#privacy">${L('Confidentialité','Privacy','الخصوصية')}</a></div>`);
const originalAppHome=appHome;
window.appHome=u=>{
  const notice=u.status==='active'?'':`<div class="statusNotice" role="status">${u.status==='rejected'?L('Votre demande a été refusée. Contactez le bureau.','Your application was declined. Contact the board.','تم رفض طلبك. اتصل بالمكتب.'):L('Votre adhésion est en cours de validation.','Your membership is awaiting approval.','طلب عضويتك في انتظار الموافقة.')}</div>`;
  const actions=isAdmin(u)?`<div class="v2-actions"><button onclick="appGo('members')">${ico('members')}${L('Valider les adhésions','Review applications','مراجعة العضويات')}</button><button onclick="appGo('publish')">${ico('publish')}${L('Créer une publication','Create a post','إنشاء منشور')}</button><button onclick="appGo('audit')">${ico('audit')}${L('Journal d’activité','Activity log','سجل النشاط')}</button></div>`:'';
  return notice+actions+originalAppHome(u);
};
function appAudit(){
  return `<div class="panel"><div class="ph"><h3>${L('Journal d’activité','Activity log','سجل النشاط')}</h3><div class="sp"></div><button class="btn btn-ghost btn-sm" onclick="loadAudit()">${L('Actualiser','Refresh','تحديث')}</button></div><div id="auditLog" class="muted" aria-live="polite">${L('Chargement…','Loading…','جار التحميل…')}</div></div>`;
}
const auditResource=k=>({profiles:L('Membres','Members','الأعضاء'),posts:L('Publications','Posts','المنشورات'),mandates:L('Mandats','Terms','العهدات'),bureau_slots:L('Bureau','Board','المكتب'),history_entries:L('Histoire','History','التاريخ'),gallery_photos:L('Galerie','Gallery','المعرض'),notifications:L('Notifications','Notifications','الإشعارات'),past_presidents:L('Présidences','Presidents','الرؤساء'),polls:L('Votes','Votes','التصويت')}[k]||k);
const auditAction=k=>({INSERT:L('Création','Created','إنشاء'),UPDATE:L('Modification','Updated','تعديل'),DELETE:L('Suppression','Deleted','حذف')}[k]||k);
async function loadAudit(){
  const el=$('#auditLog');if(!el||!isAdmin(me()))return;
  try{
    const result=await sb.from('activity_audit').select('occurred_at,actor_id,entity,action,record_id').order('occurred_at',{ascending:false}).limit(50);
    const rows=chk(result);if(!el.isConnected)return;
    if(!rows.length){el.textContent=L('Aucune activité enregistrée.','No recorded activity.','لا يوجد نشاط مسجل.');return;}
    el.innerHTML=`<table class="audit-table"><thead><tr><th>${L('Date','Date','التاريخ')}</th><th>${L('Auteur','Actor','المنفذ')}</th><th>${L('Ressource','Resource','المورد')}</th><th>Action</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${E(new Date(r.occurred_at).toLocaleString(lang))}</td><td>${byId(r.actor_id)?fullName(byId(r.actor_id)):'—'}</td><td>${E(auditResource(r.entity))}</td><td>${E(auditAction(r.action))}</td></tr>`).join('')}</tbody></table>`;
  }catch(e){if(el.isConnected)el.textContent=L('Journal indisponible. Installer la migration V2 ou réessayer.','Log unavailable. Install the V2 migration or retry.','السجل غير متاح. ثبّت ترقية V2 أو أعد المحاولة.');}
}
function offlineNotice(){
  if(!offlineMode)return '';
  return `<div class="siteNotice" role="status">${L('Mode lecture : connexion indisponible. Les informations affichées sont issues de l’archive intégrée.','Read-only mode: connection unavailable. Showing bundled archive information.','وضع القراءة: الاتصال غير متاح. البيانات من الأرشيف المدمج.')} <button onclick="location.reload()">${L('Réessayer','Retry','إعادة المحاولة')}</button></div>`;
}
function offlineLogin(){
  return subHero(L('Espace membre indisponible','Member area unavailable','فضاء العضوية غير متاح'),L('La connexion sera disponible lorsque le service sera rétabli.','Sign-in will return when the service is restored.','سيعود تسجيل الدخول عند استعادة الخدمة.'))+
  `<section class="sec"><div class="wrap"><button class="btn btn-p" onclick="location.reload()">${L('Réessayer','Retry','إعادة المحاولة')}</button> <a class="btn btn-ghost" href="#home">${T('nav_home')}</a></div></section>`+footer();
}
function publicArchive(){
  const s=seed(), ppl={};s.mandates.forEach(m=>m.board.forEach(b=>{
    const p=s.members.find(x=>x.id===b.id);if(p)ppl[b.id]={id:p.id,firstName:E(p.firstName),lastName:E(p.lastName),role:b.role,status:'active'};
  }));
  DB={...s,ppl,members:[],pending:[],notifs:[],activeCount:null};
  byId=id=>DB.ppl[id]||null;session={userId:null};offlineMode=true;
  // Archive : une année = un nom, comme en ligne
  DB.history=DB.history.filter(h=>h.type!=='president').concat({id:'a1977',year:'1977',cat:'debuts',type:'milestone',title:'La fondation',body:'Mohamed Mouldi El Ayari fonde la Jeune Chambre Internationale de Jendouba.',people:[{name:'Mohamed Mouldi El Ayari'}]},
    PRESIDENTS.map(([y,n])=>({id:'p'+y,year:y,cat:'archives',type:'president',title:'Présidence',body:'Parmi nos plus grands leaders.',people:[{name:n,photo:(MEDIA.presidents||{})[y]||''}]})));
  sortHistory();
}
const PRESIDENTS=[["1977","Mohamed Mouldi El Ayari"],["1978","Mohamed Moncef El Barouni"],["1979","Cherif Lachneni"],["1980","Abed Errazek El Ayadi"],["1981","Elayech Ben Fallah"],["1982","Mahmoud El Barouni"],["1983","Mohamed Mongi El Hajji"],["1984","Abed El Azziz Alayet"],["1985","Rachid El Barouni"],["1986","Ridha Saidi"],["1987","Allela El Midani"],["1988","Abed El Hak Hannachi"],["1989","Abed El Hamid Ayari"],["1990","Mohamed Boubakri"],["1991","Chaker Chorfi"],["1992","Adel Boughanmi"],["1993","Khmayes El Jebeli"],["1994","Fathi Chatti"],["1995","Tarek Bouslimi"],["1996","Anouar Hamdi"],["1997","Salah El Ayadi"],["1998","Abed El Karim Boubaker"],["1999","Riadh Baklouti"],["2000","Fadhel Maaroufi"],["2001","Fathi Sebai"],["2002","Saber Brinsi"],["2003","Mounir Ben Hamida"],["2004","Ines Soumer"],["2005","Lotfi El Soudani"],["2006","Issam El Souli"],["2007","Chaker El Ayari"],["2008","Imed Barhoumi"],["2009","Ridha El Khechini"],["2010","Noomen El Mejri"],["2011","Hanen Nahdi"],["2012","Wathik Bouslimi"],["2013","Mohamed Amine Barhoumi"],["2014","Kais Ennajar"],["2015","Radhouen Saidi"],["2016","Mohamed Anouar Barouni"],["2017","Moncef El Abidi"],["2018","Warda Houli"],["2019","Marouen Hellai"],["2020","Assad Ghazouani"],["2021","Chahnez Zaidi"],["2022","Nizar Mersni"],["2023","Donia Feddaoui"],["2024","Zaid Chorfi"],["2025","Ichrak Frihi"],["2026","Seif Eddine Boulehmi"]];
const originalModal=modal, originalClose=closeModal;
window.modal=html=>{
  dialogTrigger=document.activeElement;originalModal(html);
  $('#modal').setAttribute('role','dialog');$('#modal').setAttribute('aria-modal','true');
  $('#modal').setAttribute('aria-label',L('Fenêtre de dialogue','Dialog','نافذة حوار'));
};
window.closeModal=()=>{
  const wasOpen=$('#modalBg').classList.contains('show');originalClose();
  if(wasOpen&&dialogTrigger&&dialogTrigger.isConnected)dialogTrigger.focus();
};
document.addEventListener('keydown',e=>{
  if(e.key!=='Tab'||!$('#modalBg').classList.contains('show'))return;
  const f=$$('#modal button,#modal a[href],#modal input,#modal select,#modal textarea').filter(x=>!x.disabled&&x.getClientRects().length);
  if(!f.length)return;
  if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1).focus();}
  else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus();}
});

/* ---------- Votes du bureau ---------- */
IC.votes='<path d="m9 12 2 2 4-4"/><path d="M5 7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v12H5z"/><path d="M22 19H2"/>';
Object.assign(TR,{"Votes":["Votes","التصويت"],"Conseil juridique":["Legal advisor","المستشار القانوني"],"Past Président·e · Conseil":["Immediate Past President · Advisor","الرئيس السابق المباشر · مستشار"],"Modifier le nom":["Edit name","تعديل الاسم"],"Prénom et nom":["Full name","الاسم واللقب"],"Le nom s’affiche sur le site. Pour voter, la personne doit avoir un compte lié.":["The name is shown on the site. To vote, the person needs a linked account.","يظهر الاسم على الموقع. للتصويت يجب ربط حساب الشخص."],"Vote ouvert":["Vote opened","تم فتح التصويت"],"A voté !":["Vote recorded!","تم التصويت!"],"Vote terminé":["Vote closed","انتهى التصويت"],"Vote annulé":["Vote cancelled","أُلغي التصويت"],"Nouveau vote du bureau":["New board vote","تصويت جديد للمكتب"],"Un vote est ouvert. Consultez l’onglet « Votes » de votre espace.":["A vote is open. See the “Votes” tab in your area.","تصويت مفتوح. راجع تبويب «التصويت» في فضائك."],"Choisissez la date de fin.":["Choose the end date.","اختر تاريخ الانتهاء."]});
const pollsToVote=()=>(DB.polls||[]).filter(p=>p.can_vote&&!p.voted).length;
const pollDate=d=>new Date(d).toLocaleString({fr:'fr-FR',en:'en-GB',ar:'ar-TN'}[lang],{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
function pollCard(p,admin){
  const total=p.options.reduce((n,o)=>n+(o.votes||0),0),cand=p.options.filter(o=>!/^(abstention|abstain|امتناع)$/i.test(o.label)),top=Math.max(0,...cand.map(o=>o.votes||0)),win=top?cand.filter(o=>o.votes===top):[];
  const why=p.voted?'✓ '+L('Votre vote est enregistré.','Your vote is recorded.','تم تسجيل صوتك.'):p.past?L('En tant que Past Président·e, vous suivez ce sujet sans voter.','As Immediate Past President, you can follow this topic but not vote.','بصفتك الرئيس السابق، يمكنك متابعة الموضوع دون تصويت.'):p.concerned?L('Vous êtes la personne concernée : vous ne votez pas.','You are the person concerned, so you cannot vote.','أنت الشخص المعني، لذلك لا يمكنك التصويت.'):L('Seuls les membres du bureau dont le compte est lié peuvent voter.','Only board members with a linked account can vote.','يمكن فقط لأعضاء المكتب المرتبطة حساباتهم التصويت.');
  return `<article class="panel poll ${p.closed?'closed':''}"><div class="pollTop"><span class="badge ${p.closed?'':'pending'}">${p.closed?L('Terminé','Closed','منتهٍ'):L('En cours','Open','جارٍ')}</span><span class="pill">${p.kind==='discipline'?L('Conseil de discipline','Disciplinary vote','مجلس تأديب'):L('Décision du bureau','Board decision','قرار المكتب')}</span><span class="muted">${p.closed?L('Terminé le','Closed on','انتهى في')+' '+pollDate(p.ended_at||p.closes_at):L('Jusqu’au','Until','إلى غاية')+' '+pollDate(p.closes_at)}</span></div>
  <h3>${p.title}</h3>${p.subject?`<p class="pollSub">${L('Membre concerné·e :','Member concerned:','العضو المعني:')} <b>${p.subject}</b></p>`:''}${p.details?`<p class="muted pollTxt">${p.details.replace(/\n/g,'<br>')}</p>`:''}
  <div class="pollOpts">${p.options.map(o=>p.closed?`<div class="pollRes ${win.includes(o)?'win':''}"><i style="width:${total?Math.round(o.votes/total*100):0}%"></i><b>${o.label}</b><span>${o.votes} · ${total?Math.round(o.votes/total*100):0} %</span></div>`:p.can_vote&&!p.voted?`<button type="button" class="pollBtn" onclick="askVote('${p.id}','${o.id}')">${o.label}</button>`:`<div class="pollRes"><b>${o.label}</b></div>`).join('')}</div>
  <div class="pollFoot"><span class="muted">${p.voters} ${L(p.voters>1?'votes':'vote',p.voters===1?'vote':'votes','أصوات')}${p.electors!=null?' / '+p.electors+' '+L('votants','voters','ناخبين'):''}</span><span class="muted">${p.closed?(!total?L('Aucun vote.','No votes.','لا أصوات.'):!win.length?L('Abstention générale : aucune décision.','Everyone abstained: no decision.','امتناع عام: لا قرار.'):win.length>1?L('Égalité : le bureau doit trancher.','Tie: the board must decide.','تعادل: على المكتب أن يحسم.'):L('Résultat :','Result:','النتيجة:')+' <b>'+win[0].label+'</b>'):p.can_vote&&!p.voted?L('Vote secret et définitif.','Secret and final vote.','التصويت سري ونهائي.'):why}</span>
  ${admin&&!p.closed?`<span class="sp"></span>${p.voters?`<button class="btn btn-ghost btn-sm" onclick="askClose('${p.id}')">${L('Terminer le vote','Close vote','إنهاء التصويت')}</button>`:`<button class="btn btn-ghost btn-sm" onclick="cancelPoll('${p.id}')">${L('Annuler ce vote','Cancel vote','إلغاء التصويت')}</button>`}`:''}</div></article>`;
}
function appVotes(u){
  const admin=isAdmin(u);
  if(!DB.polls)return `<div class="panel"><p>${L('Les votes ne sont pas encore installés. Lancez le script 3-mise-a-jour.sql dans Supabase.','Votes are not installed yet. Run 3-mise-a-jour.sql in Supabase.','التصويت غير مثبت بعد. شغّل 3-mise-a-jour.sql في Supabase.')}</p></div>`;
  return `${admin?`<div class="panel pollNew"><div><h3>${L('Une décision à prendre ?','A decision to make?','قرار يجب اتخاذه؟')}</h3><p class="muted">${L('Le bureau vote à bulletin secret. Le ou la Past Président·e voit le sujet, sans voter.','The board votes by secret ballot. The Immediate Past President sees the topic but does not vote.','يصوّت المكتب سريًا. الرئيس السابق يرى الموضوع دون تصويت.')}</p></div><button class="btn btn-p" onclick="newPoll()">${ico('votes',18)} ${L('Créer un vote','Create a vote','إنشاء تصويت')}</button></div>`:''}${DB.polls.length?DB.polls.map(p=>pollCard(p,admin)).join(''):`<div class="panel">${emptyBox(L('Aucun vote pour le moment','No votes yet','لا يوجد تصويت حاليًا'))}</div>`}`;
}
const POLL_PRESETS=()=>({decision:L('Pour\nContre\nAbstention','For\nAgainst\nAbstain','مع\nضد\nامتناع'),discipline:L('Rester membre\nQuitter la JCI\nAbstention','Stay a member\nLeave JCI\nAbstain','البقاء عضوًا\nمغادرة الغرفة\nامتناع')});
function newPoll(){
  const d=new Date(Date.now()+3*864e5);d.setMinutes(0,0,0);const iso=new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);
  modal(`<h3>${L('Créer un vote','Create a vote','إنشاء تصويت')}</h3><form onsubmit="return createPoll(event)" style="margin-top:16px">
  <div class="field"><label>${L('Type','Type','النوع')}</label><select name="kind" onchange="pollKind(this)"><option value="decision">${L('Décision du bureau','Board decision','قرار المكتب')}</option><option value="discipline">${L('Conseil de discipline (un membre)','Disciplinary vote (a member)','مجلس تأديب (عضو)')}</option></select></div>
  <div class="field" id="pollSubject" hidden><label>${L('Membre concerné·e','Member concerned','العضو المعني')}</label><select name="subject"><option value="">—</option>${DB.members.map(m=>`<option value="${m.id}">${fullName(m)}</option>`).join('')}</select></div>
  <div class="field"><label>${L('Question','Question','السؤال')}</label><input name="title" required minlength="3" maxlength="140"></div>
  <div class="field"><label>${L('Explication (les faits, simplement)','Explanation (just the facts)','التوضيح (الوقائع فقط)')}</label><textarea name="details" rows="3" maxlength="2000"></textarea></div>
  <div class="field"><label>${L('Choix (un par ligne)','Choices (one per line)','الخيارات (واحد في كل سطر)')}</label><textarea name="options" rows="3" required>${POLL_PRESETS().decision}</textarea></div>
  <div class="field"><label>${L('Fin du vote','Voting ends','نهاية التصويت')}</label><input type="datetime-local" name="end" required value="${iso}"></div>
  <div style="display:flex;gap:10px;justify-content:flex-end"><button type="button" class="btn btn-ghost" onclick="closeModal()">${L('Annuler','Cancel','إلغاء')}</button><button class="btn btn-p">${L('Ouvrir le vote','Open the vote','فتح التصويت')}</button></div></form>`);
}
function pollKind(s){const f=s.form,P=POLL_PRESETS(),dis=s.value==='discipline';$('#pollSubject').hidden=!dis;f.subject.required=dis;if(Object.values(P).includes(f.options.value))f.options.value=P[s.value];}
function askVote(p,o){const q=DB.polls.find(x=>x.id===p),c=q.options.find(x=>x.id===o);
  modal(`<h3>${L('Confirmer votre vote ?','Confirm your vote?','تأكيد التصويت؟')}</h3><p style="margin:12px 0 6px">${q.title}</p><p style="font-size:20px;font-weight:800;color:var(--blue)">${c.label}</p><p class="muted" style="margin:10px 0 20px;font-size:14px">${L('Votre choix est secret et ne pourra plus être modifié.','Your choice is secret and cannot be changed.','اختيارك سري ولا يمكن تغييره.')}</p><div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn btn-ghost" onclick="closeModal()">${L('Annuler','Cancel','إلغاء')}</button><button class="btn btn-p" onclick="castVote('${p}','${o}')">${L('Voter','Vote','تصويت')}</button></div>`);}
function askClose(p){const q=DB.polls.find(x=>x.id===p);
  modal(`<h3>${L('Terminer le vote maintenant ?','Close the vote now?','إنهاء التصويت الآن؟')}</h3><p class="muted" style="margin:12px 0 20px">${q.voters} / ${q.electors} ${L('ont voté. Les résultats seront visibles par le bureau et personne ne pourra plus voter.','have voted. Results become visible to the board and nobody else can vote.','صوّتوا. ستظهر النتائج للمكتب ولن يتمكن أحد من التصويت.')}</p><div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn btn-ghost" onclick="closeModal()">${L('Annuler','Cancel','إلغاء')}</button><button class="btn btn-p" onclick="closePoll('${p}')">${L('Terminer','Close','إنهاء')}</button></div>`);}
