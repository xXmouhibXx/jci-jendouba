/* Version réelle : relie le site à Supabase. Les droits sont vérifiés par la base (schema.sql). */
const CFG=window.JCI_CONFIG||{};let sb=null,uid=null,busy=false;
Object.assign(TR,{"Réactiver":["Reactivate","إعادة التفعيل"],"Mot de passe oublié ?":["Forgot password?","نسيت كلمة السر؟"],"Chargement…":["Loading…","جارٍ التحميل…"],"Compte lié":["Linked account","الحساب المرتبط"],"Poste":["Position","المنصب"],"Ajouter un poste":["Add a position","إضافة منصب"],"Intitulé":["Title","التسمية"],"Mandat":["Term","العهدة"],"Vacant":["Vacant","شاغر"],"Enregistré":["Saved","تم الحفظ"],"Email ou mot de passe incorrect.":["Wrong email or password.","البريد أو كلمة السر غير صحيحة."],"Géré dans « Bureau & Passation »":["Managed in \"Board & handover\"","يُدار في «المكتب والتسليم»"]});
const chk=r=>{if(r.error)throw r.error;return r.data;};
const must=r=>{const d=chk(r);if(!d||!d.length)throw new Error('Action non autorisée.');return d;};
const errMsg=e=>{const m=String(e&&e.message||e);return /Invalid login/i.test(m)?'Email ou mot de passe incorrect.':/already registered|already exists/i.test(m)?'Cet email est déjà utilisé.':/not confirmed/i.test(m)?'Confirmez d’abord votre email.':/row-level security|permission denied/i.test(m)?'Action non autorisée.':/fetch|network/i.test(m)?'Connexion impossible. Vérifiez votre internet.':E(m);};
const imgOf=u=>/^local:/.test(u||'')?{imgId:u.slice(6)}:{img:safeUrl(u)};
const split=n=>{const w=String(n||'').trim().split(/\s+/);return{firstName:E(w[0]),lastName:E(w.slice(1).join(' '))};};
const day=t=>String(t||'').slice(0,10);
const person=p=>({id:p.id,firstName:E(p.first_name),lastName:E(p.last_name),email:E(p.email),phone:E(p.phone),bio:E(p.bio),photo:safeUrl(p.photo_url),linkedin:safeUrl(p.linkedin),facebook:safeUrl(p.facebook),showEmail:p.show_email,showPhone:p.show_phone,role:p.role,owner:p.role==='owner',status:p.status||'pending',joinedYear:p.joined_year||''});
async function pull(){
 const t=n=>sb.from(n).select('*');
 const pub=await Promise.all([t('posts').order('created_at',{ascending:false}),t('history_entries'),t('gallery_photos').order('created_at',{ascending:false}),t('bureau_public'),t('past_presidents').order('ended_at')]);
 const [posts,hist,gal,bur,past]=pub.map(chk);
 const [prof,names,nots,tar,reads,regs]=uid?(await Promise.all([t('profiles').order('created_at'),t('member_names'),t('notifications').order('created_at',{ascending:false}),t('notification_targets'),t('notification_reads'),t('event_registrations')])).map(chk):[[],[],[],[],[],[]];
 const polls=uid?await sb.rpc('list_polls').then(r=>r.error?null:r.data):[];
 const ppl={};
 names.forEach(p=>ppl[p.id]=person({...p,status:'active'}));
 const board=bur.map(s=>{const id=s.profile_id||'slot-'+s.slot_id;
  if(s.name&&!ppl[id])ppl[id]={id,...split(s.name),photo:safeUrl(s.photo_url),linkedin:safeUrl(s.linkedin),facebook:safeUrl(s.facebook),email:E(s.email),showEmail:!!s.email,phone:E(s.phone),showPhone:!!s.phone,role:s.role,status:'active'};
  else if(s.name&&s.profile_id)Object.assign(ppl[id],{linkedin:safeUrl(s.linkedin),facebook:safeUrl(s.facebook),email:E(s.email),showEmail:!!s.email,phone:E(s.phone),showPhone:!!s.phone});
  return{id:s.name?id:null,slot:s.slot_id,linked:s.profile_id,role:s.role,title:s.title?E(s.title):'',kind:s.kind||'',year:s.year,cur:s.is_current};});
 prof.forEach(p=>ppl[p.id]=person(p));
 const years=[...new Set(board.map(b=>b.year))].sort((a,b)=>b-a);
 CUR_YEAR=(board.find(b=>b.cur)||{year:CUR_YEAR}).year;
 DB={ppl,polls:polls&&polls.map(p=>({...p,title:E(p.title),details:E(p.details),subject:E(p.subject),options:p.options.map(o=>({...o,label:E(o.label)}))})),activeCount:uid?names.length:null,members:prof.filter(p=>p.status==='active').map(p=>ppl[p.id]),pending:prof.filter(p=>p.status==='pending').map(p=>ppl[p.id]),refused:prof.filter(p=>p.status==='rejected').map(p=>ppl[p.id]),
  mandates:years.map(y=>{const b=board.filter(x=>x.year===y),pr=b.find(x=>x.role==='president');return{year:y,presidentId:pr&&pr.id,board:b};}),
  past:past.map(p=>({id:p.profile_id,name:E(p.full_name),year:p.year})),
  posts:posts.map(p=>({id:p.id,type:p.type,title:E(p.title),cat:E(p.category),body:E(p.body),location:E(p.location),eventDate:p.event_date||'',...imgOf(p.image_url),fy:p.image_url==='local:g9'?'56%':'',authorId:p.author_id,date:day(p.created_at),going:regs.filter(r=>r.post_id===p.id).map(r=>r.profile_id)})),
  history:hist.map(h=>({id:h.id,year:E(h.year_label),cat:E(h.category),type:h.type,title:E(h.title),body:E(h.body),highlight:h.highlight,people:(Array.isArray(h.people)?h.people:[]).map(p=>({name:E(p.name),linkedin:safeUrl(p.linkedin),raw:p.photo||null,photo:/^local:/.test(p.photo||'')?((MEDIA.presidents||{})[p.photo.slice(6)]||''):safeUrl(p.photo)}))})),
  gallery:gal.map(g=>({id:g.id,label:E(g.label),cat:E(g.category),hero:g.in_hero,...(/^local:/.test(g.image_url)?{srcId:g.image_url.slice(6)}:{src:safeUrl(g.image_url)})})),
  notifs:nots.map(n=>({id:n.id,title:E(n.title),body:E(n.body),fromId:n.from_id,date:day(n.created_at),target:n.target!=='user'?n.target:tar.some(x=>x.notification_id===n.id&&x.profile_id===uid)?uid:'custom',readBy:reads.filter(r=>r.notification_id===n.id).map(r=>r.profile_id)}))};
 sortHistory();session={userId:uid&&ppl[uid]?uid:null};
}
byId=id=>(DB.ppl&&DB.ppl[id])||null;
window.save=()=>true;window.load=()=>{};
function redraw(){if(location.hash==='#app-dash'){const y=scrollY;renderApp();window.scrollTo({top:y,behavior:'instant'});}else{const y=scrollY;go(location.hash);window.scrollTo({top:y,behavior:'instant'});}}
async function act(fn,msg,then){if(busy)return false;busy=true;document.body.style.cursor='progress';
 const submit=document.activeElement;if(submit?.tagName==='BUTTON')submit.disabled=true;
 try{await fn();await pull();if(msg)toast(msg,'ok');(then||redraw)();}catch(e){console.error(e);toast(errMsg(e),'err');}finally{busy=false;document.body.style.cursor='';if(submit?.isConnected)submit.disabled=false;}return false;}
const shrinkP=(file,max)=>new Promise((resolve,reject)=>{
 if(!file||(file.type&&!/^image\/(?!svg)/i.test(file.type))||file.size>30*1024*1024)
   return reject(new Error('Choisissez une photo (30 Mo maximum).'));
 const url=URL.createObjectURL(file),im=new Image();
 im.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Photo illisible sur cet appareil. Essayez en JPG ou PNG.'));};
 im.onload=()=>{try{
   if(im.width*im.height>110e6)throw new Error('Image trop grande.');
   const k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');
   c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));
   const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
   ctx.drawImage(im,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.78));
 }catch(e){reject(e);}finally{URL.revokeObjectURL(url);}};
 im.src=url;
});
async function upload(file,max){const d=await shrinkP(file,max),bin=atob(d.split(',')[1]),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
 const path=uid+'/'+crypto.randomUUID()+'.jpg';chk(await sb.storage.from('media').upload(path,new Blob([a],{type:'image/jpeg'}),{contentType:'image/jpeg'}));return sb.storage.from('media').getPublicUrl(path).data.publicUrl;}
const val=(f,k)=>f[k].value.trim();const link=v=>{v=v.trim();if(!v)return null;if(!/^https?:\/\//i.test(v))v='https://'+v;return v;};
/* comptes */
const _login=viewLogin;window.viewLogin=s=>{const d=document.createElement('div');d.innerHTML=_login(s);d.querySelectorAll('.demoNote,.trust').forEach(x=>x.remove());[...d.querySelectorAll('p')].filter(p=>p.textContent.includes('Version de démonstration')).forEach(p=>p.remove());
 const email=d.querySelector('[name=email]'),pw=d.querySelector('[name=pw]');
 email.setAttribute('autocomplete','email');pw.setAttribute('autocomplete',s?'new-password':'current-password');
 if(s){pw.setAttribute('minlength','12');d.querySelector('[name=fn]').maxLength=60;d.querySelector('[name=ln]').maxLength=60;
 d.querySelector('form').insertAdjacentHTML('beforeend','<p class="muted" style="margin-top:12px;font-size:14px">Utilisez un mot de passe de 12 caractères minimum. <a href="#privacy" style="text-decoration:underline">Confidentialité</a></p>');}
 else d.querySelector('form').insertAdjacentHTML('beforeend','<button type="button" class="linkb" onclick="forgot()">Mot de passe oublié ?</button>');return d.innerHTML;};
window.doLogin=e=>{e.preventDefault();const f=e.target;act(async()=>{const d=chk(await sb.auth.signInWithPassword({email:val(f,'email'),password:f.pw.value}));uid=d.user.id;},'',()=>{appTab='home';location.hash='#app-dash';});return false;};
window.doSignup=e=>{e.preventDefault();const f=e.target;let wait=false;act(async()=>{const d=chk(await sb.auth.signUp({email:val(f,'email'),password:f.pw.value,options:{data:{first_name:val(f,'fn'),last_name:val(f,'ln'),phone:val(f,'phone')},emailRedirectTo:location.origin}}));if(d.session)uid=d.user.id;else wait=true;},'',()=>{if(wait){modal('<h3>Vérifiez votre email</h3><p class="muted" style="margin-top:10px">Cliquez sur le lien reçu pour activer votre compte.</p>');return;}toast(isOwner(me())?'Compte propriétaire créé':'Compte créé ! En attente de validation du bureau.','ok');appTab='home';location.hash='#app-dash';});return false;};
window.forgot=async()=>{const em=document.querySelector('.authForm [name=email]').value.trim();if(!em){toast('Écrivez d’abord votre email.','err');return;}try{const r=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin});toast(r.error?'Envoi impossible. Contactez le président.':'Si ce compte existe, un email a été envoyé.',r.error?'err':'ok');}catch(e){toast('Envoi impossible. Contactez le président.','err');}};
window.newPass=e=>{e.preventDefault();const p=e.target.pw.value;act(async()=>{chk(await sb.auth.updateUser({password:p}));},'Enregistré',()=>{closeModal();redraw();});return false;};
window.logout=async()=>{try{chk(await sb.auth.signOut());uid=null;await pull();toast('À bientôt !');location.hash='#home';}
 catch(e){uid=null;publicArchive();go('#home');toast(errMsg(e),'err');}};
/* publications */
window.createPost=e=>{e.preventDefault();const f=e.target,ev=f.type.value==='event',id=editId;let pid=id;
 if(ev&&!f.eventDate.value){toast('Choisissez la date de l’événement.','err');return false;}
 act(async()=>{const v={type:f.type.value,title:val(f,'title'),category:val(f,'cat'),body:val(f,'body'),location:ev?val(f,'location')||null:null,event_date:ev?f.eventDate.value||null:null};
  if(f.photo.files[0])v.image_url=await upload(f.photo.files[0],1200);
  if(id)must(await sb.from('posts').update(v).eq('id',id).select('id'));
  else{pid=must(await sb.from('posts').insert({...v,author_id:uid}).select('id'))[0].id;if(f.notify&&f.notify.checked)chk(await sb.from('notifications').insert({title:v.title,body:v.body.slice(0,160),from_id:uid,target:'all'}));}
 },'Publication en ligne !',()=>{editId=null;appTab='home';location.hash='#post-'+pid;});return false;};
window.delPost=id=>act(async()=>must(await sb.from('posts').delete().eq('id',id).select('id')),'Publication supprimée',()=>location.hash==='#app-dash'?renderApp():(location.hash='#news-all'));
window.joinEv=id=>{const p=DB.posts.find(x=>x.id===id),inn=p.going.includes(uid);act(async()=>chk(inn?await sb.from('event_registrations').delete().eq('post_id',id).eq('profile_id',uid):await sb.from('event_registrations').insert({post_id:id,profile_id:uid})));};
/* notifications */
window.readNotif=id=>{const n=DB.notifs.find(x=>x.id===id);if(!n||n.readBy.includes(uid))return;
 return act(async()=>chk(await sb.from('notification_reads').insert({notification_id:id,profile_id:uid})));};
window.sendNotif=e=>{e.preventDefault();const f=e.target,t=f.target.value,who=t==='custom'?$$('#customT input:checked').map(c=>c.value):[];if(t==='custom'&&!who.length){toast('Sélectionnez au moins un membre','err');return false;}
 act(async()=>{const id=crypto.randomUUID();chk(await sb.from('notifications').insert({id,title:val(f,'title'),body:val(f,'body'),from_id:uid,target:t==='custom'?'user':t}));if(who.length)chk(await sb.from('notification_targets').insert(who.map(p=>({notification_id:id,profile_id:p}))));},'Notification envoyée ✓',()=>appGo('broadcast'));return false;};
/* profil */
window.saveProfile=e=>{e.preventDefault();const f=e.target;act(async()=>must(await sb.from('profiles').update({first_name:val(f,'fn'),last_name:val(f,'ln'),phone:val(f,'phone')||null,bio:val(f,'bio')||null,linkedin:link(f.linkedin.value),facebook:link(f.facebook.value),show_email:f.showEmail.checked,show_phone:f.showPhone.checked}).eq('id',uid).select('id')),'Profil enregistré');return false;};
window.uploadPhoto=e=>{const file=e.target.files[0];if(file)act(async()=>{const photo_url=await upload(file,500);must(await sb.from('profiles').update({photo_url}).eq('id',uid).select('id'));},'Photo mise à jour');};
/* membres et bureau */
window.approve=id=>act(async()=>{chk(await sb.rpc('set_member_status',{target:id,new_status:'active'}));const n=crypto.randomUUID();chk(await sb.from('notifications').insert({id:n,title:'Adhésion validée',body:'Bienvenue officiellement à la JCI Jendouba !',from_id:uid,target:'user'}));chk(await sb.from('notification_targets').insert({notification_id:n,profile_id:id}));},'Enregistré');
window.reject=id=>act(async()=>chk(await sb.rpc('set_member_status',{target:id,new_status:'rejected'})),'Enregistré');
window.removeMember=id=>askDel(`reject('${id}')`);
const _members=appMembers;window.appMembers=u=>{const d=document.createElement('div');d.innerHTML=_members(u);
 d.querySelectorAll('.mrow').forEach((r,i)=>{const p=DB.members[i],c=r.lastElementChild;c.innerHTML=p.role==='owner'?'<span class="muted">Propriétaire</span>':p.role==='president'?'<span class="muted">Via la passation</span>':`<button class="btn btn-ghost btn-sm" onclick="removeMember('${p.id}')" title="Supprimer">${ico('trash',17)}</button>`;});
 if((DB.refused||[]).length)d.insertAdjacentHTML('beforeend',`<div class="panel"><div class="ph"><h3>Comptes refusés ou retirés (${DB.refused.length})</h3></div><table><tbody>${DB.refused.map(p=>`<tr><td><b>${fullName(p)}</b><br><small class="muted">${p.email}</small></td><td style="text-align:end"><button class="btn btn-ghost btn-sm" onclick="approve('${p.id}')">Réactiver</button></td></tr>`).join('')}</tbody></table></div>`);
 return d.innerHTML;};
window.appHandover=u=>{const m=DB.mandates.find(x=>x.year===CUR_YEAR),opt=(sel,none)=>`<option value="">${none}</option>`+DB.members.map(c=>`<option value="${c.id}" ${c.id===sel?'selected':''}>${fullName(c)}</option>`).join('');
 const rows=[...m.board].sort(bySlot).map(s=>{const p=byId(s.id),lock=s.role==='president'&&(!isOwner(u)||s.linked);
  return `<tr><td><b>${s.title||roleTitle(s.role)}</b><br><small class="muted">${p?fullName(p):'Vacant'}</small>${s.role!=='president'&&!s.linked?` <button type="button" class="linkb" style="font-size:12.5px;margin:0;padding:0" onclick="askName('${s.slot}')">Modifier le nom</button>`:''}</td><td>${lock?'<span class="muted">Via la passation</span>':`<select class="sel" aria-label="Compte lié" onchange="assignSlot('${s.slot}',this.value)">${opt(s.linked,'— Choisir un membre —')}</select>`}</td><td>${s.role==='president'||s.kind==='past_president'?'':`<button class="btn btn-ghost btn-sm" title="Supprimer" onclick="askDel(&quot;removeSlot('${s.slot}')&quot;)">${ico('trash',16)}</button>`}</td></tr>`;}).join('');
 return `<div class="grid2" style="align-items:start"><div class="panel"><h3 style="margin-bottom:14px">Bureau exécutif ${CUR_YEAR}</h3>
  <table><thead><tr><th>Poste</th><th>Compte lié</th><th></th></tr></thead><tbody>${rows}</tbody></table>
  <form onsubmit="return addSlot(event)" class="row2" style="margin-top:20px;align-items:end"><div class="field"><label>Ajouter un poste</label><select name="role">${['vice_president','secretary_general','treasurer','bureau_member'].map(r=>`<option value="${r}">${roleTitle(r)}</option>`).join('')}</select></div><div class="field"><label>Intitulé</label><input name="title" maxlength="60"></div><button class="btn btn-ghost btn-sm" style="width:max-content">Enregistrer</button></form></div>
  <div class="panel" style="border:1.5px solid rgba(246,183,51,.5)"><h3 style="margin-bottom:8px">Passation de la présidence</h3><p class="muted" style="font-size:14px;margin-bottom:16px">Transmettez vos privilèges de président·e à un·e membre. L’ancien·ne président·e rejoint l’arbre des présidents, et le·la successeur·e obtient tous les droits d’administration.</p>
  <div class="field"><label>Nouveau·elle président·e</label><select id="succ">${opt('','— Choisir un membre —')}</select></div>
  <div class="field"><label>Mandat</label><select id="hyear"><option>${CUR_YEAR+1}</option><option>${CUR_YEAR}</option></select></div>
  <button class="btn btn-g" onclick="doHandover()">Transmettre la présidence</button></div></div><div class="panel"><h3 style="margin-bottom:18px">Nos présidents</h3>${presidentsTree()}</div>`;};
window.assignSlot=(s,t)=>act(async()=>chk(await sb.rpc('assign_slot',{slot:s,target:t||null})),'Enregistré');
window.askName=s=>{const b=DB.mandates.find(x=>x.year===CUR_YEAR).board.find(x=>x.slot===s),p=byId(b.id);modal(`<h3>${b.title||roleTitle(b.role)}</h3><form onsubmit="return nameSlot(event,'${s}')" style="margin-top:16px"><div class="field"><label>Prénom et nom</label><input name="n" maxlength="120" value="${p?fullName(p):''}"></div><p class="muted" style="font-size:13px;margin-bottom:14px">Le nom s’affiche sur le site. Pour voter, la personne doit avoir un compte lié.</p><button class="btn btn-p">Enregistrer</button></form>`);};
window.nameSlot=(e,s)=>{e.preventDefault();const n=e.target.n.value;act(async()=>chk(await sb.rpc('name_slot',{slot:s,new_name:n})),'Enregistré',()=>{closeModal();redraw();});return false;};
window.removeSlot=s=>act(async()=>chk(await sb.rpc('remove_slot',{slot:s})),'Enregistré');
window.addSlot=e=>{e.preventDefault();const f=e.target;act(async()=>chk(await sb.rpc('add_slot',{new_role:f.role.value,new_title:f.title.value})),'Enregistré');return false;};
window.doHandover=()=>{const id=$('#succ').value,y=+$('#hyear').value;if(!id){toast('Choisissez un·e successeur·e','err');return;}
 modal(`<h3>Confirmer la passation</h3><p style="margin:12px 0 20px"><b>${fullName(byId(id))}</b> · ${y}</p><div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn btn-ghost btn-sm" onclick="closeModal()">Annuler</button><button class="btn btn-g btn-sm" onclick="confirmHandover('${id}',${y})">Confirmer la passation</button></div>`);};
window.confirmHandover=(id,y)=>{closeModal();act(async()=>chk(await sb.rpc('handover_presidency',{successor:id,new_year:y})),'Enregistré',()=>appGo(isAdmin(me())?'handover':'home'));};
/* histoire et galerie */
window.addHistory=e=>{e.preventDefault();const f=e.target,id=hEdit,old=id?DB.history.find(h=>h.id===id).people:[];act(async()=>{const file=f.photo.files[0],np=file?await upload(file,500):null;const v={year_label:val(f,'year'),category:f.cat.value,type:f.type.value,title:val(f,'title'),body:val(f,'body')||'Parmi nos plus grands leaders.',people:f.people.value.split('\n').map(l=>l.split('|')).filter(l=>l[0].trim()).map((l,i,a)=>{const name=l[0].trim(),o=old.find(x=>dec(x.name)===name)||(a.length===old.length?old[i]:null);return{name,linkedin:link(l[1]||''),photo:i===0&&np?np:o?o.raw:null};})};
 must(id?await sb.from('history_entries').update(v).eq('id',id).select('id'):await sb.from('history_entries').insert(v).select('id'));},'Enregistré',()=>{hEdit=null;appGo('histoire');});return false;};
window.delHistory=id=>act(async()=>must(await sb.from('history_entries').delete().eq('id',id).select('id')),'Enregistré');
window.addGallery=e=>{e.preventDefault();const f=e.target;act(async()=>{const image_url=await upload(f.file.files[0],1400);must(await sb.from('gallery_photos').insert({image_url,label:val(f,'label'),category:f.cat.value,in_hero:f.hero.checked}).select('id'));},'Photo ajoutée',()=>appGo('galerie'));return false;};
window.delGallery=id=>act(async()=>must(await sb.from('gallery_photos').delete().eq('id',id).select('id')),'Enregistré');
window.toggleHero=id=>act(async()=>must(await sb.from('gallery_photos').update({in_hero:!DB.gallery.find(g=>g.id===id).hero}).eq('id',id).select('id')),'Enregistré');
window.setLabel=(id,v)=>{if(v.trim())act(async()=>must(await sb.from('gallery_photos').update({label:v.trim()}).eq('id',id).select('id')),'Enregistré');};
window.appOwner=()=>`<div class="panel"><h3 style="margin-bottom:12px">Administration</h3><table><tbody>${[['Membres actifs',DB.members.length],['Adhésions en attente',DB.pending.length],['Publications',DB.posts.length],['Notifications',DB.notifs.length]].map(([a,b])=>`<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</tbody></table></div>`;
window.renderDemo=()=>{$('#demo').style.display='none';};
const _render=renderApp;window.renderApp=()=>{_render();if(appTab==='profile'){const m=document.querySelector('.main form [name=email]');if(m)m.readOnly=true;}};
/* votes du bureau */
window.createPoll=e=>{e.preventDefault();const f=e.target,end=new Date(f.end.value);if(isNaN(end)){toast('Choisissez la date de fin.','err');return false;}
 act(async()=>chk(await sb.rpc('create_poll',{p_title:val(f,'title'),p_details:val(f,'details'),p_kind:f.kind.value,p_options:f.options.value.split('\n'),p_subject:f.kind.value==='discipline'?f.subject.value||null:null,p_closes:end.toISOString()})),'Vote ouvert',()=>{closeModal();redraw();});return false;};
window.castVote=(p,o)=>{closeModal();act(async()=>chk(await sb.rpc('cast_vote',{p_poll:p,p_option:o})),'A voté !');};
window.closePoll=p=>{closeModal();act(async()=>chk(await sb.rpc('close_poll',{p_poll:p})),'Vote terminé');};
window.cancelPoll=p=>act(async()=>chk(await sb.rpc('cancel_poll',{p_poll:p})),'Vote annulé');
/* démarrage */
(async()=>{const box=t=>{$('#app').innerHTML=`<div class="bootbox"><img src="${MEDIA.logo}" alt="JCI Jendouba" width="190"><p>${t}</p></div>`;trWalk($('#app'));};window.renderDemo();
 if(!/^https?:\/\/.+/.test(CFG.url||'')||!CFG.key){box('Configuration manquante : ouvrez config.js et collez l’adresse et la clé publique Supabase.');return;}
 if(/^sb_secret_/.test(CFG.key)||(()=>{try{return JSON.parse(atob(CFG.key.split('.')[1])).role==='service_role';}catch(e){return false;}})()){box('Cette clé est secrète. Remplacez-la par la clé publique (publishable) et régénérez la clé secrète dans Supabase.');return;}
 box('Chargement…');let recover=/type=recovery/.test(location.hash);
 try{sb=supabase.createClient(CFG.url.trim().replace(/\/+$/,''),CFG.key.trim());const s=(await sb.auth.getSession()).data.session;uid=s?s.user.id:null;
  if(/access_token=|error=/.test(location.hash))history.replaceState(null,'',location.pathname);
  sb.auth.onAuthStateChange((ev,s)=>{if(ev==='SIGNED_OUT'&&uid){uid=null;setTimeout(()=>pull().then(redraw),0);}});
  try{await pull();}catch(e){if(!uid||!/JWT|PGRST30/i.test((e.code||'')+(e.message||'')))throw e;uid=null;await sb.auth.signOut({scope:'local'});await pull();}}catch(e){console.error(e);uid=null;publicArchive();go(location.hash||'#home');return;}
 go(location.hash||'#home');if(recover)modal('<h3>Nouveau mot de passe</h3><form onsubmit="return newPass(event)" style="margin-top:16px"><div class="field"><input type="password" name="pw" minlength="12" required></div><button class="btn btn-p">Enregistrer</button></form>');
 document.addEventListener('visibilitychange',async()=>{if(document.hidden||busy)return;try{await pull();if(['#home','','#news-all'].includes(location.hash)||(location.hash==='#app-dash'&&['home','notifs','members','votes'].includes(appTab)))redraw();}catch(e){}});
})();
