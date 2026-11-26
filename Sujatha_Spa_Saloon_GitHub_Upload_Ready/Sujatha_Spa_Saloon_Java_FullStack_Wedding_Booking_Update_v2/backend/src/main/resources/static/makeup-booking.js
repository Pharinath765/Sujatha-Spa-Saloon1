
(()=>{
"use strict";

const $=s=>document.querySelector(s);

const form=$('#makeupBookingForm'),
type=$('#makeupType'),
wedding=$('#weddingFields'),
normal=$('#normalFields'),
message=$('#bookingMessage');

const successDialog=$('#bookingSuccessDialog'),
successBookingId=$('#successBookingId');

$('#closeBookingDialog').addEventListener('click',()=>successDialog.close());

const selectedWedding=()=>document.querySelector('input[name="weddingSelection"]:checked')?.value||'muhurtham';

function setMode(){
 const isWedding=type.value==='Wedding Makeup';

 wedding.hidden=!isWedding;
 normal.hidden=isWedding||!type.value;

 const selection=selectedWedding();

 $('#muhurthamFields').hidden=!isWedding||selection==='reception';
 $('#receptionFields').hidden=!isWedding||selection==='muhurtham';

 $('#muhurthamDate').required=isWedding&&selection!=='reception';
 $('#muhurthamTime').required=isWedding&&selection!=='reception';

 $('#receptionDate').required=isWedding&&selection!=='muhurtham';
 $('#receptionTime').required=isWedding&&selection!=='muhurtham';

 $('#weddingVenue').required=isWedding;

 ['eventDate','eventTime','eventVenue'].forEach(id=>$('#'+id).required=!isWedding&&!!type.value);
}

type.addEventListener('change',setMode);

document.querySelectorAll('input[name="weddingSelection"]').forEach(el=>el.addEventListener('change',setMode));

setMode();

function show(text,kind){
 message.textContent=text;
 message.className='booking-message '+kind;
 message.hidden=false;
}

function phoneDigits(v){
 return String(v||'').replace(/\D/g,'');
}

form.addEventListener('submit',async e=>{
 e.preventDefault();
 message.hidden=true;

 const phone=phoneDigits($('#customerPhone').value);

 if(phone.length<10||phone.length>15)
  return show('Please enter a valid phone number.','error');

 const isWedding=type.value==='Wedding Makeup';

 let details;

 if(isWedding){
  const selection=selectedWedding();

  details={
   wedding_selection:selection,
   venue:$('#weddingVenue').value.trim()
  };

  if(selection!=='reception')
   details.muhurtham={
    date:$('#muhurthamDate').value,
    time:$('#muhurthamTime').value
   };

  if(selection!=='muhurtham')
   details.reception={
    date:$('#receptionDate').value,
    time:$('#receptionTime').value
   };

 }else{
  details={
   event_date:$('#eventDate').value,
   event_time:$('#eventTime').value,
   venue:$('#eventVenue').value.trim()
  };
 }

 const payload={
  customerName:$('#customerName').value.trim(),
  phone:$('#customerPhone').value.trim(),
  makeupType:type.value,
  eventDetails:details,
  additionalRequirements:$('#additionalRequirements').value.trim()
 };

 const btn=$('#submitBooking');

 btn.disabled=true;
 btn.textContent='Submitting…';

 try{

  const r=await fetch(window.API_BASE_URL+'/api/bookings',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify(payload)
  });

  const data=await r.json().catch(()=>null);

  if(!r.ok)
   throw new Error(data?.message||data?.error||'Could not submit your request. Please try again.');

  const bookingId=data?.booking_id||data?.bookingId||data?.id;

  if(!bookingId)
   throw new Error('The request may have been received, but no Booking ID was returned. Please contact the salon before submitting again.');

  successBookingId.textContent=String(bookingId);

  form.reset();
  setMode();

  successDialog.showModal();

 }catch(err){

  show(err.message,'error');

 }finally{

  btn.disabled=false;
  btn.textContent='Submit Booking Request';

 }

});

})();
