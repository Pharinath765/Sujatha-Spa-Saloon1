
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];

let token='',content={},bookings=[];

// IMPORTANT: Initialize calendar variables before any functions use them.
let calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);
let selectedCalendarDate='';

const API_BASE=(window.API_BASE_URL||'').replace(/\/+$/,'');

/* ---------------- API HANDLER ---------------- */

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
 }catch{
  if(raw)throw Error('The server returned an invalid response.');
 }

 if(!r.ok)
  throw Error(data.message||data.error||('Request failed ('+r.status+')'));

 return data;
}

/* ---------------- RESPONSE NORMALIZATION ---------------- */

function unwrapContent(data){
 if(!data)return {};

 if(data.content&&typeof data.content==='object')
  return data.content;

 if(Array.isArray(data)){
  if(data.length&&data[0]?.content)
   return data[0].content;

  return {};
 }

 if(data.data&&typeof data.data==='object'){
  if(data.data.content&&typeof data.data.content==='object')
   return data.data.content;

  return data.data;
 }

 return data;
}

function unwrapBookings(data){
 if(Array.isArray(data))
  return data;

 if(data&&Array.isArray(data.bookings))
  return data.bookings;

 if(data&&Array.isArray(data.data))
  return data.data;

 if(data&&data.data&&Array.isArray(data.data.bookings))
  return data.data.bookings;

 if(data&&Array.isArray(data.content))
  return data.content;

 return null;
}

/* ---------------- WHATSAPP ---------------- */

function normalizeWhatsAppNumber(phoneNumber){
 let digits=String(phoneNumber??'').replace(/\D/g,'');

 if(digits.startsWith('00'))
  digits=digits.slice(2);

 if(digits.length===11&&digits.startsWith('0'))
  digits=digits.slice(1);

 if(digits.length===10)
  digits='91'+digits;

 if(digits.length<8||digits.length>15)
  return '';

 return digits;
}

function openWhatsAppMessage(phoneNumber,message){
 const digits=normalizeWhatsAppNumber(phoneNumber);

 if(!digits){
  alert('This phone number is not valid for WhatsApp. Please check the customer number.');
  return;
 }

 const url='https://wa.me/'+digits+'?text='+encodeURIComponent(message);
 window.open(url,'_blank','noopener');
}

/* ---------------- COMMON HELPERS ---------------- */

function status(s){
 const element=$('#status');
 if(element)element.textContent=s;
}

function makeButton(label,onClick,className='admin-btn'){
 const button=document.createElement('button');
 button.type='button';
 button.className=className;
 button.textContent=label;
 button.addEventListener('click',onClick);
 return button;
}

function clone(v){
 return JSON.parse(JSON.stringify(v));
}

function normalize(){
 if(!content.services||typeof content.services!=='object'||Array.isArray(content.services))
  content.services={};

 if(!Array.isArray(content.gallery))
  content.gallery=[];

 if(!Array.isArray(content.portfolioSections))
  content.portfolioSections=[...new Set(content.gallery.map(g=>g.section).filter(Boolean))];

 if(!content.settings||typeof content.settings!=='object')
  content.settings={};

 if(!Array.isArray(content.disabledServices))
  content.disabledServices=[];
}

/* ---------------- SAVE CONTENT ---------------- */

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

/* ---------------- ADMIN LOGIN ---------------- */

async function enter(){
 await api('/auth/v1/user');

 const response=await api('/rest/v1/site_content?id=eq.main&select=content');

 content=unwrapContent(response);
 normalize();

 if($('#login'))$('#login').hidden=true;
 if($('#dashboard'))$('#dashboard').hidden=false;
 if($('#signOut'))$('#signOut').hidden=false;

 const s=content.settings;

 for(const [id,k] of [
  ['whatsappNumber','whatsapp'],
  ['instagramUrl','instagram'],
  ['mapsUrl','maps'],
  ['reviewUrl','reviewUrl'],
  ['addressField','address']
 ]){
  const element=$('#'+id);
  if(element)element.value=s[k]||'';
 }

 drawServices();
 drawSections();
 drawGallery();
 updateCounts();

 await loadBookings();
}

function showView(name){
 if(name==='calendar')
  drawCalendar();

 $$('.admin-view').forEach(v=>{
  v.hidden=v.id!=='view-'+name;
 });

 $$('.admin-nav button').forEach(b=>{
  b.classList.toggle('active',b.dataset.view===name);
 });
}

$$('.admin-nav button').forEach(b=>{
 b.addEventListener('click',()=>showView(b.dataset.view));
});

$$('[data-go]').forEach(b=>{
 b.addEventListener('click',()=>showView(b.dataset.go));
});

/* ---------------- SIGN IN ---------------- */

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

  const raw=await r.text();
  let d={};

  try{
   d=raw?JSON.parse(raw):{};
  }catch{}

  if(!r.ok)
   throw Error(d.message||d.error||'Login failed');

  await enter();

 }catch(e){
  $('#loginMessage').textContent=e.message;
 }
};

/* ---------------- SIGN OUT ---------------- */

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

/* ---------------- SETTINGS ---------------- */

$('#saveSettings').onclick=async()=>{
 try{
  const s=content.settings||{};

  for(const [id,k] of [
   ['whatsappNumber','whatsapp'],
   ['instagramUrl','instagram'],
   ['mapsUrl','maps'],
   ['reviewUrl','reviewUrl'],
   ['addressField','address']
  ]){
   const element=$('#'+id);
   if(element)s[k]=element.value.trim();
  }

  content.settings=s;
  await saveContent(['settings']);

 }catch(e){
  status(e.message);
 }
};

/* ---------------- SERVICES ---------------- */

function drawServices(){
 const host=$('#serviceEditor');
 if(!host)return;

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

/* ---------------- PORTFOLIO SECTIONS ---------------- */

function sections(){
 return content.portfolioSections;
}

function drawSections(){
 const list=$('#portfolioSectionList');
 if(!list)return;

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

  rename.onclick=()=>{
   const next=prompt('Enter the new section name:',name)?.trim();

   if(!next||next===name)return;

   if(sections().includes(next))
    return status('That section already exists.');

   content.portfolioSections[i]=next;

   content.gallery.forEach(g=>{
    if(g.section===name)g.section=next;
   });

   drawSections();
   drawGallery();
  };

  const remove=document.createElement('button');
  remove.className='admin-btn danger';
  remove.textContent='Remove';

  remove.onclick=()=>{
   if(!confirm('Remove this section? Photos in this section will also be removed.'))
    return;

   content.portfolioSections.splice(i,1);
   content.gallery=content.gallery.filter(g=>g.section!==name);

   drawSections();
   drawGallery();
  };

  row.append(rename,remove);
  list.append(row);
 });
}

$('#addPortfolioSection').onclick=()=>{
 const name=prompt('Enter a new portfolio section name:')?.trim();

 if(!name)return;

 if(sections().includes(name))
  return status('That section already exists.');

 content.portfolioSections.push(name);
 drawSections();
 drawGallery();
};

$('#savePortfolioSections').onclick=async()=>{
 try{
  await saveContent(['portfolioSections','gallery']);
 }catch(e){
  status(e.message);
 }
};

/* ---------------- GALLERY ---------------- */

function drawGallery(){
 const host=$('#galleryList');
 if(!host)return;

 host.replaceChildren();

 content.gallery.forEach((photo,i)=>{
  const row=document.createElement('div');
  row.className='gallery-admin-item';

  const image=document.createElement('img');
  image.src=photo.url;
  image.alt=photo.title||'Portfolio image';

  const info=document.createElement('div');
  info.className='gallery-admin-info';

  const title=document.createElement('strong');
  title.textContent=photo.title||'Untitled';

  const section=document.createElement('small');
  section.textContent=photo.section||'Uncategorized';

  info.append(title,section);

  const actions=document.createElement('div');
  actions.className='admin-actions';

  const edit=document.createElement('button');
  edit.className='admin-btn secondary';
  edit.textContent='Edit';

  edit.onclick=()=>{
   const nextTitle=prompt('Photo title:',photo.title||'');
   if(nextTitle===null)return;

   const nextSection=prompt('Section:',photo.section||'');
   if(nextSection===null)return;

   photo.title=nextTitle.trim();
   photo.section=nextSection.trim();

   if(photo.section&&!sections().includes(photo.section))
    content.portfolioSections.push(photo.section);

   drawSections();
   drawGallery();
  };

  const del=document.createElement('button');
  del.className='admin-btn danger';
  del.textContent='Remove';

  del.onclick=()=>{
   if(!confirm('Remove this portfolio photo?'))return;

   content.gallery.splice(i,1);
   drawGallery();
  };

  actions.append(edit,del);
  row.append(image,info,actions);
  host.append(row);
 });
}

$('#addPhoto').onclick=()=>{
 const title=$('#photoTitle').value.trim();
 const url=$('#photoUrl').value.trim();
 const section=$('#photoSection').value.trim();

 if(!title||!url||!section)
  return status('Enter the photo title, image URL and section.');

 if(!/^https?:\/\//i.test(url))
  return status('Enter a valid image URL.');

 if(!sections().includes(section))
  content.portfolioSections.push(section);

 content.gallery.push({title,url,section});

 $('#photoTitle').value='';
 $('#photoUrl').value='';

 drawSections();
 drawGallery();
};

$('#saveGallery').onclick=async()=>{
 const before=clone(content);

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

/* ---------------- DASHBOARD COUNTS ---------------- */

function updateCounts(){
 const galleryCount=$('#galleryCount');
 const pendingCount=$('#pendingCount');
 const approvedCount=$('#approvedCount');
 const rejectedCount=$('#rejectedCount');
 const totalCount=$('#totalCount');

 if(galleryCount)
  galleryCount.textContent=(content.gallery||[]).length;

 if(pendingCount)
  pendingCount.textContent=bookings.filter(b=>String(b.status||'pending').toLowerCase()==='pending').length;

 if(approvedCount)
  approvedCount.textContent=bookings.filter(b=>String(b.status||'').toLowerCase()==='approved').length;

 if(rejectedCount)
  rejectedCount.textContent=bookings.filter(b=>String(b.status||'').toLowerCase()==='rejected').length;

 if(totalCount)
  totalCount.textContent=bookings.length;
}

/* ---------------- BOOKING DETAILS ---------------- */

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

/* ---------------- CALENDAR EVENTS ---------------- */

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

/* ---------------- DRAW CALENDAR ---------------- */

function drawCalendar(){
 const grid=$('#calendarGrid');
 if(!grid)return;

 const year=calendarMonth.getFullYear();
 const month=calendarMonth.getMonth();

 const monthElement=$('#calendarMonth');

 if(monthElement){
  monthElement.textContent=calendarMonth.toLocaleDateString(undefined,{
   month:'long',
   year:'numeric'
  });
 }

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

  const number=document.createElement('span');
  number.className='calendar-day-number';
  number.textContent=day;

  btn.append(number);

  if(dayEvents.length){
   const count=document.createElement('span');
   count.className='calendar-event-count';
   count.textContent=dayEvents.length+' booking'+(dayEvents.length===1?'':'s');
   btn.append(count);
  }

  btn.onclick=()=>{
   selectedCalendarDate=key;
   drawCalendar();
   drawCalendarDetails(key);
  };

  grid.append(btn);
 }

 drawCalendarDetails(selectedCalendarDate||new Date().toISOString().slice(0,10));
}

/* ---------------- CALENDAR BOOKING DETAILS ---------------- */

function drawCalendarDetails(date){
 const host=$('#calendarDetails');
 if(!host)return;

 host.replaceChildren();

 if(!date){
  host.textContent='Select a date to view bookings.';
  return;
 }

 const events=calendarEvents().filter(e=>e.date===date);

 const heading=document.createElement('h3');
 heading.textContent=localDateLabel(date);
 host.append(heading);

 if(!events.length){
  const empty=document.createElement('p');
  empty.textContent='No bookings for this date.';
  host.append(empty);
  return;
 }

 events.forEach(ev=>{
  const b=ev.booking;

  const card=document.createElement('article');
  card.className='calendar-booking-card';

  const name=document.createElement('strong');
  name.textContent=b.customer_name||'Customer';

  const details=document.createElement('p');
  details.textContent=ev.label+' · '+(ev.time||'Time not specified');

  const phone=document.createElement('p');
  phone.textContent='Phone: '+(b.phone||'Not provided');

  const venue=document.createElement('p');
  venue.textContent='Venue: '+(ev.venue||'Not provided');

  const message='Hello '+b.customer_name+', regarding your '+ev.label+' appointment for '+b.makeup_type+' on '+date+' at '+ev.time+'.';

  const whatsapp=makeButton('WhatsApp message',()=>{
   openWhatsAppMessage(b.phone,message);
  });

  card.append(name,details,phone,venue,whatsapp);
  host.append(card);
 });
}

/* ---------------- CALENDAR NAVIGATION ---------------- */

$('#calendarPrev').onclick=()=>{
 calendarMonth.setMonth(calendarMonth.getMonth()-1);
 drawCalendar();
};

$('#calendarNext').onclick=()=>{
 calendarMonth.setMonth(calendarMonth.getMonth()+1);
 drawCalendar();
};

$('#calendarToday').onclick=()=>{
 calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);
 selectedCalendarDate=new Date().toISOString().slice(0,10);
 drawCalendar();
};

/* ---------------- LOAD BOOKINGS ---------------- */

async function loadBookings(){
 const host=$('#bookingList');

 if(host)
  host.textContent='Loading bookings...';

 try{
  const response=await api('/rest/v1/makeup_bookings?select=*');
  const result=unwrapBookings(response);

  if(result===null){
   console.error('Unexpected bookings API response:',response);
   throw Error('Unexpected bookings response from server. Please check the API response.');
  }

  bookings=result;

  drawBookings();
  updateCounts();
  drawCalendar();

 }catch(e){
  console.error('Unable to load bookings:',e);

  if(host){
   host.replaceChildren();

   const error=document.createElement('p');
   error.className='admin-muted';
   error.textContent='Unable to load bookings: '+e.message;

   host.append(error);
  }

  status(e.message);
 }
}

/* ---------------- DRAW BOOKINGS ---------------- */

function drawBookings(){
 const host=$('#bookingList');
 if(!host)return;

 host.replaceChildren();

 const selectedFilter=String($('#bookingFilter')?.value||'all').trim().toLowerCase();

 const sorted=[...bookings]
  .filter(b=>{
   const bookingStatus=String(b.status||'pending').trim().toLowerCase();
   return selectedFilter==='all'||bookingStatus===selectedFilter;
  })
  .sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));

 if(sorted.length===0){
  const empty=document.createElement('p');
  empty.className='admin-muted';

  empty.textContent=selectedFilter==='all'
   ?'No makeup bookings found.'
   :'No '+selectedFilter+' bookings found.';

  host.append(empty);
  return;
 }

 sorted.forEach(b=>{
  const card=document.createElement('article');
  card.className='booking-card';

  const head=document.createElement('div');
  head.className='booking-card-head';

  const title=document.createElement('strong');
  title.textContent=(b.customer_name||'Customer')+' — '+(b.makeup_type||'Makeup');

  const statusBadge=document.createElement('span');
  statusBadge.className='booking-status '+String(b.status||'pending').toLowerCase();
  statusBadge.textContent=b.status||'pending';

  head.append(title,statusBadge);

  const details=document.createElement('div');
  details.className='booking-card-details';

  details.innerHTML=
   '<p><strong>Booking ID:</strong> '+esc(b.booking_id)+'</p>'+
   '<p><strong>Phone:</strong> '+esc(b.phone)+'</p>'+
   '<p><strong>Email:</strong> '+esc(b.email)+'</p>'+
   '<p><strong>Event details:</strong></p>'+
   eventDescription(b);

  const actions=document.createElement('div');
  actions.className='admin-actions';

  if(String(b.status||'pending').toLowerCase()==='pending'){
   actions.append(
    makeButton('Approve',()=>updateBooking(b,'approved'),'admin-btn'),
    makeButton('Reject',()=>updateBooking(b,'rejected'),'admin-btn danger')
   );
  }

  const msg='Hello '+b.customer_name+', your '+b.makeup_type+' request ('+b.booking_id+') has been '+b.status+'. Please contact Sujatha Spa & Saloon if you have any questions.';

  const wa=makeButton('WhatsApp message',()=>{
   openWhatsAppMessage(b.phone,msg);
  });

  actions.append(wa);

  card.append(head,details,actions);
  host.append(card);
 });
}

/* ---------------- UPDATE BOOKING STATUS ---------------- */

async function updateBooking(booking,newStatus){
 if(!confirm('Are you sure you want to '+newStatus+' this booking?'))
  return;

 try{
  await api('/rest/v1/makeup_bookings?booking_id=eq.'+encodeURIComponent(booking.booking_id),{
   method:'PATCH',
   body:JSON.stringify({status:newStatus})
  });

  booking.status=newStatus;

  drawBookings();
  updateCounts();
  drawCalendar();

  status('Booking '+newStatus+' successfully.');

 }catch(e){
  status(e.message);
 }
}

/* ---------------- FILTER AND REFRESH ---------------- */

$('#bookingFilter')?.addEventListener('change',drawBookings);

$('#refreshBookings').onclick=loadBookings;

/* ---------------- INITIALIZE ---------------- */

(async()=>{
 try{
  await enter();
 }catch(e){
  console.error('Admin initialization error:',e);
  status(e.message);
 }
})();
