
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
let token='',content={},bookings=[];

const API_BASE=(window.API_BASE_URL||'').replace(/\/+$/,'');

async function api(path,opts={}){
 const method=(opts.method||'GET').toUpperCase();
 let url=path,body=opts.body;

 if(path.startsWith('/auth/v1/user'))
  url='/api/admin/session';

 else if(path.startsWith('/rest/v1/site_content'))
  url='/api/admin/content';

 else if(path.startsWith('/rest/v1/rpc/admin_merge_site_content')){
  url='/api/admin/content';
  body=JSON.stringify(JSON.parse(body||'{}').p_patch||{});
 }

 else if(path.startsWith('/rest/v1/makeup_bookings?select='))
  url='/api/admin/bookings';

 else if(path.startsWith('/rest/v1/makeup_bookings?booking_id=eq.'))
  url='/api/admin/bookings/'+encodeURIComponent(decodeURIComponent(path.split('booking_id=eq.')[1]||''));

 const headers={'Content-Type':'application/json',...(opts.headers||{})};

 const r=await fetch(API_BASE+url,{
  method:path.includes('admin_merge_site_content')?'PUT':method,
  headers,
  body,
  credentials:'include'
 });

 const raw=await r.text();
 let data={};

 try{
  data=raw?JSON.parse(raw):{};
 }catch{}

 if(!r.ok)
  throw Error(data.message||data.error||('Request failed ('+r.status+')'));

 return data;
}

function status(s){
 $('#status').textContent=s;
}

function clone(v){
 return JSON.parse(JSON.stringify(v));
}

function normalize(){
 if(!content.services||typeof content.services!=='object')
  content.services={};

 if(!Array.isArray(content.gallery))
  content.gallery=[];

 if(!Array.isArray(content.portfolioSections))
  content.portfolioSections=[...new Set(content.gallery.map(g=>g.section).filter(Boolean))];

 if(!content.settings)
  content.settings={};

 if(!Array.isArray(content.disabledServices))
  content.disabledServices=[];
}

async function saveContent(keys){
 const patch={};

 (keys||[]).forEach(k=>{
  patch[k]=content[k];
 });

 await api('/rest/v1/rpc/admin_merge_site_content',{
  method:'POST',
  body:JSON.stringify({p_patch:patch})
 });

 status('Saved successfully. Refresh the customer website to see the update.');
}

async function enter(){
 await api('/auth/v1/user');

 content=await api('/rest/v1/site_content?id=eq.main&select=content');

 normalize();

 $('#login').hidden=true;
 $('#dashboard').hidden=false;
 $('#signOut').hidden=false;

 const s=content.settings;

 for(const [id,k] of [
  ['whatsappNumber','whatsapp'],
  ['instagramUrl','instagram'],
  ['mapsUrl','maps'],
  ['reviewUrl','reviewUrl'],
  ['addressField','address']
 ])
  $('#'+id).value=s[k]||'';

 drawServices();
 drawSections();
 drawGallery();
 updateCounts();

 await loadBookings();
}

function showView(name){
 if(name==='calendar')
  drawCalendar();

 $$('.admin-view').forEach(v=>v.hidden=v.id!=='view-'+name);

 $$('.admin-nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
}

$$('.admin-nav button').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));

$$('[data-go]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.go)));

$('#signIn').onclick=async()=>{
 $('#loginMessage').textContent='';

 try{
  const r=await fetch(API_BASE+'/api/admin/login',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   credentials:'include',
   body:JSON.stringify({
    email:$('#email').value.trim(),
    password:$('#password').value
   })
  });

  const d=await r.json();

  if(!r.ok)
   throw Error(d.message||'Login failed');

  await enter();

 }catch(e){
  $('#loginMessage').textContent=e.message;
 }
};

$('#signOut').onclick=async()=>{
 try{
  await fetch(API_BASE+'/api/admin/logout',{
   method:'POST',
   credentials:'include'
  });
 }finally{
  location.reload();
 }
};

$('#saveSettings').onclick=async()=>{
 try{
  const s=content.settings||{};

  for(const [id,k] of [
   ['whatsappNumber','whatsapp'],
   ['instagramUrl','instagram'],
   ['mapsUrl','maps'],
   ['reviewUrl','reviewUrl'],
   ['addressField','address']
  ])
   s[k]=$('#'+id).value.trim();

  content.settings=s;

  await saveContent(['settings']);

 }catch(e){
  status(e.message);
 }
};

function drawServices(){
 const host=$('#serviceEditor');
 host.replaceChildren();

 Object.entries(content.services).forEach(([category,items])=>{
  const card=document.createElement('section');
  card.className='service-category';

  const head=document.createElement('div');
  head.className='service-category-head';

  const title=document.createElement('strong');
  title.textContent=category;

  const actions=document.createElement('div');
  actions.className='admin-actions';

  const rename=document.createElement('button');
  rename.className='admin-btn secondary';
  rename.textContent='Rename category';

  rename.onclick=()=>{
   const next=prompt('Enter the new category name:',category)?.trim();

   if(!next||next===category)return;

   if(content.services[next])
    return status('A category with that name already exists.');

   const entries=content.services[category];

   delete content.services[category];

   content.services[next]=entries;

   content.disabledServices=content.disabledServices.map(x=>
    x.startsWith(category+'::')
     ?next+'::'+x.slice(category.length+2)
     :x
   );

   drawServices();
  };

  const remove=document.createElement('button');
  remove.className='admin-btn danger';
  remove.textContent='Remove category';

  remove.onclick=()=>{
   if(!confirm('Remove "'+category+'" and all its service names from the website?'))
    return;

   delete content.services[category];

   drawServices();
  };

  actions.append(rename,remove);
  head.append(title,actions);
  card.append(head);

  (Array.isArray(items)?items:[]).forEach((item,i)=>{
   const row=document.createElement('div');
   row.className='service-item-row';

   const input=document.createElement('input');
   input.className='service-edit-input';
   input.value=item;
   input.setAttribute('aria-label','Service name');

   input.addEventListener('change',()=>{
    const previous=content.services[category][i];
    const next=input.value.trim();

    content.services[category][i]=next;

    if(content.disabledServices.includes(category+'::'+previous)){
     content.disabledServices=content.disabledServices.filter(x=>x!==category+'::'+previous);
     content.disabledServices.push(category+'::'+next);
    }
   });

   const enabled=document.createElement('label');

   enabled.style.cssText='display:flex;align-items:center;gap:5px;font-size:11px;white-space:nowrap';

   const toggle=document.createElement('input');
   toggle.type='checkbox';
   toggle.checked=!content.disabledServices.includes(category+'::'+item);
   toggle.style.width='auto';

   toggle.addEventListener('change',()=>{
    const key=category+'::'+input.value.trim();

    content.disabledServices=content.disabledServices.filter(x=>x!==category+'::'+item);

    if(!toggle.checked)
     content.disabledServices.push(key);
   });

   enabled.append(toggle,document.createTextNode('Show'));

   const del=document.createElement('button');
   del.className='admin-btn secondary';
   del.textContent='Remove';

   del.onclick=()=>{
    if(!confirm('Remove this service from the catalogue?'))
     return;

    content.services[category].splice(i,1);

    content.disabledServices=content.disabledServices.filter(x=>x!==category+'::'+item);

    drawServices();
   };

   row.append(input,enabled,del);
   card.append(row);
  });

  const add=document.createElement('div');
  add.className='service-add-row';

  const input=document.createElement('input');
  input.className='service-edit-input';
  input.placeholder='Type a new service name';

  const btn=document.createElement('button');
  btn.className='admin-btn secondary';
  btn.textContent='Add service';

  btn.onclick=()=>{
   const value=input.value.trim();

   if(!value)
    return status('Enter a service name first.');

   if(content.services[category].some(x=>String(x).toLowerCase()===value.toLowerCase()))
    return status('That service is already listed.');

   content.services[category].push(value);

   drawServices();
  };

  add.append(input,btn);
  card.append(add);
  host.append(card);
 });
}

$('#addCategory').onclick=()=>{
 const name=prompt('Enter a new service category name:')?.trim();

 if(!name)return;

 if(content.services[name])
  return status('That category already exists.');

 content.services[name]=[];

 drawServices();
};

$('#saveServices').onclick=async()=>{
 try{
  for(const [k,v] of Object.entries(content.services)){
   if(!k.trim()||!Array.isArray(v)||v.some(x=>!String(x).trim()))
    throw Error('Please check category and service names.');

   content.services[k]=v.map(x=>String(x).trim());
  }

  await saveContent(['services','disabledServices']);

 }catch(e){
  status(e.message);
 }
};

function sections(){
 return content.portfolioSections;
}

function drawSections(){
 const list=$('#portfolioSectionList');
 list.replaceChildren();

 sections().forEach((name,i)=>{
  const row=document.createElement('div');
  row.className='gallery-admin-item';

  const label=document.createElement('strong');
  label.textContent=name;
  row.append(label);

  const rename=document.createElement('button');
  rename.className='admin-btn secondary';
  rename.textContent='Rename';

  rename.onclick=async()=>{
   const next=prompt('Rename this portfolio section:',name)?.trim();

   if(!next||next===name)return;

   if(sections().some((x,j)=>j!==i&&x.toLowerCase()===next.toLowerCase()))
    return status('That section already exists.');

   const before=clone(content);

   content.portfolioSections[i]=next;

   content.gallery.forEach(g=>{
    if(g.section===name)
     g.section=next;
   });

   try{
    await saveContent(['gallery','portfolioSections']);

    drawSections();
    drawGallery();

   }catch(e){
    content=before;
    status(e.message);
   }
  };

  const remove=document.createElement('button');
  remove.className='admin-btn secondary';
  remove.textContent='Remove section';

  remove.onclick=async()=>{
   if(!confirm('Remove this section? Existing portfolio images will remain and become Uncategorised.'))
    return;

   const before=clone(content);

   content.portfolioSections.splice(i,1);

   content.gallery.forEach(g=>{
    if(g.section===name)
     delete g.section;
   });

   try{
    await saveContent(['gallery','portfolioSections']);

    drawSections();
    drawGallery();

   }catch(e){
    content=before;
    status(e.message);
   }
  };

  row.append(rename,remove);
  list.append(row);
 });

 const sel=$('#photoSection');
 const old=sel.value;

 sel.replaceChildren();

 const blank=document.createElement('option');
 blank.value='';
 blank.textContent='Choose a section';
 sel.append(blank);

 sections().forEach(n=>{
  const o=document.createElement('option');
  o.value=n;
  o.textContent=n;
  sel.append(o);
 });

 if(sections().includes(old))
  sel.value=old;
}

$('#addPortfolioSection').onclick=async()=>{
 const name=$('#newPortfolioSection').value.trim();

 if(!name)
  return status('Enter a section name.');

 if(sections().some(s=>s.toLowerCase()===name.toLowerCase()))
  return status('That section already exists.');

 const before=clone(content);

 content.portfolioSections.push(name);

 try{
  await saveContent(['gallery','portfolioSections']);

  $('#newPortfolioSection').value='';

  drawSections();

 }catch(e){
  content=before;
  status(e.message);
 }
};

function makeButton(text,fn,cls='admin-btn secondary'){
 const b=document.createElement('button');

 b.type='button';
 b.className=cls;
 b.textContent=text;
 b.onclick=fn;

 return b;
}

function drawGallery(){
 const list=$('#galleryItems');
 list.replaceChildren();

 (content.gallery||[]).forEach((g,i)=>{
  const row=document.createElement('div');
  row.className='gallery-admin-item';

  const summary=document.createElement('div');
  summary.className='gallery-admin-summary';

  const title=document.createElement('strong');
  title.textContent=(i+1)+'. '+(g.title||'Untitled')+' — '+(g.section||'Uncategorised');

  const edit=makeButton('Edit details',()=>editor.hidden=!editor.hidden);

  const remove=makeButton('Remove listing',async()=>{
   if(!confirm('Remove this image from the website gallery? The stored image file will not be deleted.'))
    return;

   const before=clone(content);

   content.gallery.splice(i,1);

   try{
    await saveContent(['gallery','portfolioSections']);

    drawGallery();
    updateCounts();

   }catch(e){
    content=before;
    status(e.message);
   }
  },'admin-btn danger');

  summary.append(title,edit,remove);
  row.append(summary);

  const editor=document.createElement('div');
  editor.className='gallery-item-editor';
  editor.hidden=true;

  function field(labelText,value,type='text'){
   const wrap=document.createElement('div');
   wrap.className='admin-field';

   const lab=document.createElement('label');
   lab.textContent=labelText;

   const inp=document.createElement('input');
   inp.type=type;
   inp.value=value||'';

   wrap.append(lab,inp);
   editor.append(wrap);

   return inp;
  }

  const titleInput=field('Photo title',g.title);
  const urlInput=field('Image or video URL',g.url,'url');

  const sectionWrap=document.createElement('div');
  sectionWrap.className='admin-field';

  const sectionLabel=document.createElement('label');
  sectionLabel.textContent='Portfolio section';

  const sectionInput=document.createElement('select');
  sectionInput.className='service-edit-input';

  [['','Uncategorised'],...sections().map(x=>[x,x])].forEach(([v,t])=>{
   const o=document.createElement('option');
   o.value=v;
   o.textContent=t;
   sectionInput.append(o);
  });

  if(g.section&&!sections().includes(g.section)){
   const o=document.createElement('option');
   o.value=g.section;
   o.textContent=g.section+' (existing)';
   sectionInput.append(o);
  }

  sectionInput.value=g.section||'';

  sectionWrap.append(sectionLabel,sectionInput);
  editor.append(sectionWrap);

  const typeWrap=document.createElement('div');
  typeWrap.className='admin-field';

  const typeLabel=document.createElement('label');
  typeLabel.textContent='Media type';

  const typeInput=document.createElement('select');
  typeInput.className='service-edit-input';

  [['image','Image'],['video','Video']].forEach(([v,t])=>{
   const o=document.createElement('option');
   o.value=v;
   o.textContent=t;
   typeInput.append(o);
  });

  typeInput.value=g.type==='video'?'video':'image';

  typeWrap.append(typeLabel,typeInput);
  editor.append(typeWrap);

  editor.append(makeButton('Save details',async()=>{
   if(!/^https:\/\//i.test(urlInput.value.trim()))
    return status('Please enter a valid HTTPS media URL.');

   const before=clone(content);

   content.gallery[i]={
    ...content.gallery[i],
    title:titleInput.value.trim(),
    url:urlInput.value.trim(),
    section:sectionInput.value,
    type:typeInput.value
   };

   try{
    await saveContent(['gallery','portfolioSections']);

    drawGallery();

   }catch(e){
    content=before;
    status(e.message);
   }
  },'admin-btn'));

  editor.append(makeButton('Cancel',()=>editor.hidden=true));

  row.append(editor);
  list.append(row);
 });

 updateCounts();
}

$('#addPhoto').onclick=async()=>{
 const url=$('#photoUrl').value.trim();
 const section=$('#photoSection').value;

 if(!/^https:\/\//i.test(url))
  return status('Please paste a valid HTTPS image/video URL.');

 if(!section)
  return status('Please create and choose a portfolio section.');

 const before=clone(content);

 content.gallery.push({
  title:$('#photoTitle').value.trim(),
  url,
  type:$('#photoType').value,
  section
 });

 try{
  await saveContent(['gallery','portfolioSections']);

  $('#photoTitle').value='';
  $('#photoUrl').value='';

  drawGallery();

 }catch(e){
  content=before;
  status(e.message);
 }
};

$('#backupGallery').onclick=()=>{
 const data={
  exported_at:new Date().toISOString(),
  portfolioSections:content.portfolioSections||[],
  gallery:content.gallery||[]
 };

 const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});

 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);
 a.download='sujatha-portfolio-backup-'+new Date().toISOString().slice(0,10)+'.json';

 a.click();

 URL.revokeObjectURL(a.href);

 status('Gallery listing backup downloaded. This contains image URLs and metadata, not the image files themselves.');
};

function updateCounts(){
 $('#galleryCount').textContent=(content.gallery||[]).length;
 $('#pendingCount').textContent=bookings.filter(b=>b.status==='pending').length;
 $('#approvedCount').textContent=bookings.filter(b=>b.status==='approved').length;

 const rejected=bookings.filter(b=>b.status==='rejected').length;

 if($('#rejectedCount'))
  $('#rejectedCount').textContent=rejected;

 if($('#totalCount'))
  $('#totalCount').textContent=bookings.length;
}

function eventDescription(b){
 const d=b.event_details||{};

 if(b.makeup_type==='Wedding Makeup'){
  const selection=d.wedding_selection||'both';
  let out='';

  if(selection==='muhurtham'||selection==='both')
   out+='<p><strong>Muhurtham:</strong> '+esc(d.muhurtham?.date||'')+' · '+esc(d.muhurtham?.time||'')+'</p>';

  if(selection==='reception'||selection==='both')
   out+='<p><strong>Reception:</strong> '+esc(d.reception?.date||'')+' · '+esc(d.reception?.time||'')+'</p>';

  return out+'<p><strong>Venue:</strong> '+esc(d.venue||'')+'</p>';
 }

 return '<p><strong>Event:</strong> '+esc(d.event_date)+' · '+esc(d.event_time)+'</p><p><strong>Venue:</strong> '+esc(d.venue)+'</p>';
}

function esc(s){
 return String(s??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;',
  '<':'&lt;',
  '>':'&gt;',
  '"':'&quot;',
  "'":'&#39;'
 }[c]));
}

let calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);
let selectedCalendarDate='';

function calendarEvents(){
 const events=[];

 bookings.forEach(b=>{
  if(String(b.status||'').toLowerCase()==='rejected')
   return;

  const d=b.event_details||{};

  const add=(date,time,label,venue)=>{
   if(!date)return;

   const key=String(date).slice(0,10);

   if(!/^\d{4}-\d{2}-\d{2}$/.test(key))
    return;

   events.push({
    date:key,
    time:String(time||''),
    label,
    venue:String(venue||''),
    booking:b
   });
  };

  if(b.makeup_type==='Wedding Makeup'){
   const selection=d.wedding_selection||'both';

   if(selection==='muhurtham'||selection==='both')
    add(d.muhurtham?.date,d.muhurtham?.time,'Muhurtham',d.venue);

   if(selection==='reception'||selection==='both')
    add(d.reception?.date,d.reception?.time,'Reception',d.venue);

  }else{
   add(d.event_date,d.event_time,'Makeup appointment',d.venue);
  }
 });

 return events.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));
}

function localDateLabel(iso){
 const [y,m,d]=iso.split('-').map(Number);

 return new Date(y,m-1,d).toLocaleDateString(undefined,{
  weekday:'long',
  day:'numeric',
  month:'long',
  year:'numeric'
 });
}

function drawCalendar(){
 const grid=$('#calendarGrid');

 if(!grid)return;

 const year=calendarMonth.getFullYear();
 const month=calendarMonth.getMonth();

 $('#calendarMonth').textContent=calendarMonth.toLocaleDateString(undefined,{
  month:'long',
  year:'numeric'
 });

 const first=new Date(year,month,1).getDay();
 const days=new Date(year,month+1,0).getDate();

 const events=calendarEvents();
 const byDate={};

 events.forEach(ev=>(byDate[ev.date]??=[]).push(ev));

 grid.replaceChildren();

 for(let i=0;i<first;i++){
  const blank=document.createElement('div');
  blank.className='calendar-day empty';
  blank.setAttribute('aria-hidden','true');
  grid.append(blank);
 }

 for(let day=1;day<=days;day++){
  const key=year+'-'+String(month+1).padStart(2,'0')+'-'+String(day).padStart(2,'0');

  const dayEvents=byDate[key]||[];

  const btn=document.createElement('button');
  btn.type='button';

  btn.className='calendar-day'+
   (dayEvents.length?' booked':'')+
   (selectedCalendarDate===key?' selected':'');

  btn.setAttribute('aria-label',localDateLabel(key)+
   (dayEvents.length?', '+dayEvents.length+' appointment event(s)':''));

  const number=document.createElement('span');
  number.textContent=day;
  btn.append(number);

  if(dayEvents.length){
   const count=document.createElement('span');
   count.className='calendar-count';
   count.textContent=dayEvents.length+' '+(dayEvents.length===1?'event':'events');
   btn.append(count);
  }

  btn.onclick=()=>{
   selectedCalendarDate=key;
   drawCalendar();
   drawCalendarDayDetails(key,byDate[key]||[]);
  };

  grid.append(btn);
 }

 if(selectedCalendarDate&&selectedCalendarDate.slice(0,7)===year+'-'+String(month+1).padStart(2,'0')){
  drawCalendarDayDetails(selectedCalendarDate,byDate[selectedCalendarDate]||[]);

 }else if(!selectedCalendarDate){
  $('#calendarDayDetails').innerHTML='<p class="admin-muted">Select a date to view its appointments.</p>';

 }else{
  $('#calendarDayDetails').innerHTML='<p class="admin-muted">Select a date in this month to view its appointments.</p>';
 }
}

function drawCalendarDayDetails(date,dayEvents){
 const panel=$('#calendarDayDetails');

 if(!panel)return;

 panel.replaceChildren();

 const heading=document.createElement('h3');
 heading.textContent=localDateLabel(date);
 panel.append(heading);

 if(!dayEvents.length){
  const p=document.createElement('p');
  p.className='admin-muted';
  p.textContent='No makeup appointments are scheduled for this date.';
  panel.append(p);
  return;
 }

 const intro=document.createElement('p');
 intro.className='admin-muted';
 intro.textContent=dayEvents.length+' appointment event(s) on this date.';
 panel.append(intro);

 dayEvents.forEach(ev=>{
  const b=ev.booking;

  const card=document.createElement('article');
  card.className='calendar-appointment';

  const title=document.createElement('h3');
  title.textContent=b.customer_name+' — '+ev.label;

  const badge=document.createElement('span');
  badge.className='booking-status '+String(b.status||'pending');
  badge.textContent=b.status||'pending';

  title.append(badge);
  card.append(title);

  const lines=[
   ['Booking ID',b.booking_id],
   ['Phone',b.phone],
   ['Makeup type',b.makeup_type],
   ['Event',ev.label],
   ['Time',ev.time],
   ['Venue',ev.venue],
   ['Additional requirements',b.additional_requirements||'None provided']
  ];

  lines.forEach(([label,value])=>{
   const p=document.createElement('p');
   const strong=document.createElement('strong');

   strong.textContent=label+': ';

   p.append(strong,document.createTextNode(value||'Not provided'));
   card.append(p);
  });

  const actions=document.createElement('div');
  actions.className='admin-actions';

  const wa=makeButton('WhatsApp customer',()=>{
   const digits=String(b.phone||'').replace(/\D/g,'');

   const msg='Hello '+b.customer_name+', regarding your '+ev.label+' appointment for '+b.makeup_type+' on '+date+' at '+ev.time+'.';

   window.open('https://wa.me/'+digits+'?text='+encodeURIComponent(msg),'_blank','noopener');
  });

  actions.append(wa);
  card.append(actions);
  panel.append(card);
 });
}

$('#calendarPrev').addEventListener('click',()=>{
 calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);
 selectedCalendarDate='';
 drawCalendar();
});

$('#calendarNext').addEventListener('click',()=>{
 calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);
 selectedCalendarDate='';
 drawCalendar();
});

async function loadBookings(){
 const list=$('#bookingList');
 list.textContent='Loading booking requests…';

 try{
  bookings=await api('/rest/v1/makeup_bookings?select=*&order=created_at.desc');
  drawBookings();

 }catch(e){
  bookings=[];
  list.textContent='Booking records could not be loaded. Check the MySQL database and server. Details: '+e.message;
 }

 updateCounts();
 drawCalendar();
}

function drawBookings(){
 const list=$('#bookingList');
 list.replaceChildren();

 const filter=$('#bookingFilter').value;

 const filtered=bookings.filter(b=>filter==='all'||b.status===filter);

 if(!filtered.length){
  list.textContent='No bookings in this view.';
  return;
 }

 filtered.forEach(b=>{
  const card=document.createElement('article');
  card.className='booking-admin-row';

  const name=document.createElement('div');
  name.className='booking-admin-head';

  name.innerHTML=
   '<div><strong>'+esc(b.customer_name)+'</strong><p class="admin-muted">'+esc(b.booking_id)+' · '+esc(b.makeup_type)+'</p></div>'+
   '<span class="booking-status '+esc(b.status)+'">'+esc(b.status)+'</span>';

  card.append(name);

  const details=document.createElement('div');

  details.innerHTML=
   '<p><strong>Phone:</strong> '+esc(b.phone)+'</p>'+
   eventDescription(b)+
   '<p><strong>Additional requirements:</strong> '+esc(b.additional_requirements||'None provided')+'</p>'+
   '<p class="admin-muted">Received: '+new Date(b.created_at).toLocaleString()+'</p>';

  card.append(details);

  const actions=document.createElement('div');
  actions.className='admin-actions';

  if(b.status!=='approved')
   actions.append(makeButton('Approve',()=>updateBooking(b,'approved'),'admin-btn'));

  if(b.status!=='rejected')
   actions.append(makeButton('Reject',()=>updateBooking(b,'rejected'),'admin-btn danger'));

  const digits=String(b.phone||'').replace(/\D/g,'');

  const msg='Hello '+b.customer_name+', your '+b.makeup_type+' request ('+b.booking_id+') has been '+b.status+'. Please contact Sujatha Spa & Saloon if you have any questions.';

  const wa=makeButton('WhatsApp message',()=>{
   window.open('https://wa.me/'+digits+'?text='+encodeURIComponent(msg),'_blank','noopener');
  });

  actions.append(wa);
  card.append(actions);
  list.append(card);
 });
}

async function updateBooking(b,next){
 if(!confirm('Change '+b.booking_id+' to '+next+'?'))
  return;

 try{
  const changed=await api('/rest/v1/makeup_bookings?booking_id=eq.'+encodeURIComponent(b.booking_id),{
   method:'PATCH',
   headers:{Prefer:'return=representation'},
   body:JSON.stringify({
    status:next,
    updated_at:new Date().toISOString()
   })
  });

  if(!Array.isArray(changed)||changed.length!==1)
   throw Error('No booking was updated. Check admin permissions.');

  status('Booking '+b.booking_id+' updated to '+next+'.');

  await loadBookings();

 }catch(e){
  status('Could not update booking: '+e.message);
 }
}

$('#refreshBookings').onclick=loadBookings;
$('#bookingFilter').onchange=drawBookings;

api('/auth/v1/user').then(()=>enter()).catch(()=>{});
