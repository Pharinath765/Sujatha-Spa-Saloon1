
const form=document.querySelector('#statusForm'),
result=document.querySelector('#statusResult');

function esc(s){
 return String(s??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;',
  '<':'&lt;',
  '>':'&gt;',
  '"':'&quot;',
  "'":'&#39;'
 }[c]));
}

form.addEventListener('submit',async e=>{
 e.preventDefault();

 result.hidden=false;
 result.textContent='Checking…';

 try{

  const r=await fetch(window.API_BASE_URL+'/api/bookings/status',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({
    bookingId:document.querySelector('#bookingId').value.trim(),
    phone:document.querySelector('#statusPhone').value.trim()
   })
  });

  const d=await r.json().catch(()=>null);

  if(!r.ok)
   throw new Error(d?.message||'Unable to check status');

  if(!d||!d.booking_id){
   result.textContent='No matching booking found. Check the Booking ID and registered mobile number.';
   return;
  }

  const status=String(d.status||'pending').toLowerCase();
  const label=status.charAt(0).toUpperCase()+status.slice(1);

  let events='';

  const x=d.event_details||{};

  if(d.makeup_type==='Wedding Makeup'){

   const selection=x.wedding_selection||'both';

   if(selection==='muhurtham'||selection==='both'){
    events+='<p><strong>Muhurtham:</strong> '+esc(x.muhurtham?.date||'')+' at '+esc(x.muhurtham?.time||'')+'</p>';
   }

   if(selection==='reception'||selection==='both'){
    events+='<p><strong>Reception:</strong> '+esc(x.reception?.date||'')+' at '+esc(x.reception?.time||'')+'</p>';
   }

   events+='<p><strong>Venue:</strong> '+esc(x.venue||'')+'</p>';

  }else{

   events=
    '<p><strong>Event:</strong> '+esc(x.event_date||'')+' at '+esc(x.event_time||'')+'</p>'+
    '<p><strong>Venue:</strong> '+esc(x.venue||'')+'</p>';

  }

  result.innerHTML=
   '<p><strong>Booking ID:</strong> '+esc(d.booking_id)+'</p>'+
   '<p><strong>Makeup type:</strong> '+esc(d.makeup_type)+'</p>'+
   '<p><span class="status-pill '+esc(status)+'">'+esc(label)+'</span></p>'+
   events+
   (status==='approved'
    ?'<p>Your booking has been approved.</p>'
    :status==='rejected'
     ?'<p>Please contact the salon if you need more information.</p>'
     :'<p>Your request is waiting for admin approval.</p>');

 }catch(err){

  result.textContent=err.message;

 }

});
