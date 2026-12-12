const JSON_HEADERS={"content-type":"application/json; charset=utf-8","cache-control":"no-store"};
export default {
 async fetch(request,env) {
  const url=new URL(request.url);
  if(request.method==="OPTIONS")return cors(new Response(null,{status:204}),request,env);
  try {
   if(url.pathname==="/health"&&request.method==="GET")return cors(json({ok:true,service:"ramji-udyam-worker",mode:env.PAYMENT_MODE||"test",payment_configured:!!(env.RAZORPAY_KEY_ID&&env.RAZORPAY_KEY_SECRET),sheets_configured:!!(env.GOOGLE_APPS_SCRIPT_URL&&env.INTEGRATION_SHARED_SECRET),webhook_configured:!!env.RAZORPAY_WEBHOOK_SECRET}),request,env);
   if(url.pathname==="/api/applications"&&request.method==="POST")return cors(await createApplication(request,env),request,env);
   if(url.pathname==="/api/application-status"&&request.method==="GET")return cors(await getApplicationStatus(url,env),request,env);
   if(url.pathname==="/api/payment-callback"&&request.method==="GET")return paymentCallback(url,env);
   if(url.pathname==="/api/razorpay-webhook"&&request.method==="POST")return razorpayWebhook(request,env);
   return cors(json({ok:false,error:"not_found"},404),request,env);
  }catch(err){console.error("worker error",err&&err.stack?err.stack:err);return cors(json({ok:false,error:"internal_error"},500),request,env);}
 }
};

async function createApplication(request,env){
 const body=await request.json().catch(()=>null);
 if(!body||typeof body!=="object")return json({ok:false,error:"invalid_json"},400);
 const customer_name=clean(body.customer_name,100),mobile_number=clean(body.mobile_number,10),email_address=clean(body.email_address,160);
 const business_name=clean(body.business_name,120),business_type=clean(body.business_type,80),business_activity=clean(body.business_activity,300);
 const support_topic=clean(body.support_topic,150),state=clean(body.state,80),district=clean(body.district,80),consent=body.consent===true;
 if(customer_name.length<2)return json({ok:false,error:"name_required"},400);
 if(!/^[6-9][0-9]{9}$/.test(mobile_number))return json({ok:false,error:"invalid_mobile"},400);
 if(email_address&&!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email_address))return json({ok:false,error:"invalid_email"},400);
 if(!business_name||!business_type||!business_activity||!support_topic||!state||!district||!consent)return json({ok:false,error:"required_fields_missing"},400);
 if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||!env.GOOGLE_APPS_SCRIPT_URL||!env.INTEGRATION_SHARED_SECRET){
  return json({ok:false,error:"integration_not_configured",message:"सुरक्षित Payment और Google Sheet integration अभी owner setup की प्रतीक्षा में है। कृपया अभी payment न करें; WhatsApp पर संपर्क करें।"},503);
 }
 const mode=String(env.PAYMENT_MODE||"test").toLowerCase(),amountPaise=mode==="live"?19900:Number(env.TEST_AMOUNT_PAISE||100);
 if(!Number.isInteger(amountPaise)||amountPaise<100)return json({ok:false,error:"invalid_payment_amount"},500);
 const appId=makeApplicationId(),requestId=clean(body.request_id,80);
 const sheet=await sheetsCall(env,"create_application",{
  application_id:appId,request_id:requestId,customer_name,mobile_number,email_address,business_name,business_type,
  business_activity,support_topic,state,district,payment_amount_inr:amountPaise/100
 });
 if(!sheet||!sheet.ok)return json({ok:false,error:"sheet_write_failed"},502);
 const callbackUrl=env.WORKER_BASE_URL+"/api/payment-callback";
 const payPayload={
  amount:amountPaise,currency:"INR",accept_partial:false,reference_id:appId,
  description:"RAMJI DIGITAL SERVICE – Private information consultation",
  customer:{name:customer_name,contact:"+91"+mobile_number,...(email_address?{email:email_address}:{})},
  notify:{sms:false,email:false},reminder_enable:false,callback_url:callbackUrl,callback_method:"get",
  notes:{application_id:appId,service:"private information consultation",mode}
 };
 const created=await razorpayFetch(env,"POST","/v1/payment_links",payPayload);
 if(!created.ok||!created.data||!created.data.short_url){console.error("Razorpay link creation failed; HTTP",created.status);return json({ok:false,error:"payment_link_creation_failed",application_id:appId,message:"आपका अनुरोध दर्ज हुआ, लेकिन सुरक्षित भुगतान लिंक नहीं बन पाया। WhatsApp पर Application ID के साथ संपर्क करें।"},502);}
 return json({ok:true,application_id:appId,application_status:"Pending Payment",payment_mode:mode,display_fee_inr:199,actual_test_amount_inr:amountPaise/100,payment_url:created.data.short_url,message:mode==="test"?"यह ₹1 का परीक्षण भुगतान है। यह सरकारी Udyam Registration शुल्क नहीं है।":"यह वैकल्पिक निजी सूचना परामर्श सेवा का भुगतान है।"});
}
async function getApplicationStatus(url,env){
 const id=url.searchParams.get("application_id")||"";
 if(!id)return json({ok:false,error:"application_id_required"},400);
 const result=await sheetsCall(env,"get_application",{application_id:id});
 if(!result||!result.ok)return json({ok:false,error:"not_found"},404);
 return json(result);
}
async function paymentCallback(url,env){
 const p=url.searchParams,paymentId=p.get("razorpay_payment_id")||"",linkId=p.get("razorpay_payment_link_id")||"";
 const refId=p.get("razorpay_payment_link_reference_id")||"",linkStatus=p.get("razorpay_payment_link_status")||"",sig=p.get("razorpay_signature")||"";
 let verified=false;
 if(paymentId&&linkId&&refId&&linkStatus==="paid"&&sig){
  const expected=await hmacHex(env.RAZORPAY_KEY_SECRET,[linkId,refId,linkStatus,paymentId].join("|"));
  verified=timingSafeEqual(expected,sig);
  if(verified)verified=await verifyPaymentLinkAndPayment(env,linkId,refId,paymentId);
  if(verified){
   const pay=await razorpayFetch(env,"GET","/v1/payments/"+encodeURIComponent(paymentId));
   const amount=Number(pay.data&&pay.data.amount||0);
   const result=await sheetsCall(env,"record_payment",{application_id:refId,payment_id:paymentId,reference_id:refId,amount_paise:amount,webhook_status:"Callback signature and Razorpay API verified"});
   verified=!!(result&&result.ok);
  }
 }
 const target=new URL(env.SITE_BASE_URL+"/application-status.html");
 if(refId)target.searchParams.set("application_id",refId);
 target.searchParams.set("payment_verification",verified?"verified":"pending");
 return Response.redirect(target.toString(),302);
}
async function verifyPaymentLinkAndPayment(env,linkId,refId,paymentId){
 const fetched=await razorpayFetch(env,"GET","/v1/payment_links/"+encodeURIComponent(linkId));
 if(!fetched.ok)return false;
 const link=fetched.data||{};
 if(link.id!==linkId||link.reference_id!==refId||link.status!=="paid")return false;
 const payment=await razorpayFetch(env,"GET","/v1/payments/"+encodeURIComponent(paymentId));
 const p=payment.data||{};
 return payment.ok&&p.id===paymentId&&p.status==="captured"&&p.currency==="INR"&&Number(p.amount)===Number(link.amount);
}
async function razorpayWebhook(request,env){
 if(!env.RAZORPAY_WEBHOOK_SECRET||!env.INTEGRATION_SHARED_SECRET||!env.GOOGLE_APPS_SCRIPT_URL)return json({ok:false,error:"webhook_not_configured"},503);
 const raw=await request.text(),signature=request.headers.get("x-razorpay-signature")||"";
 const expected=await hmacHex(env.RAZORPAY_WEBHOOK_SECRET,raw);
 if(!timingSafeEqual(expected,signature))return json({ok:false,error:"invalid_signature"},401);
 const event=JSON.parse(raw);
 if(event.event!=="payment_link.paid")return json({ok:true,ignored:true});
 const link=event.payload&&event.payload.payment_link&&event.payload.payment_link.entity;
 const payment=event.payload&&event.payload.payment&&event.payload.payment.entity;
 if(!link||!payment||!link.reference_id||!payment.id)return json({ok:false,error:"invalid_payment_event"},400);
 if(!await verifyPaymentLinkAndPayment(env,link.id,link.reference_id,payment.id))return json({ok:false,error:"payment_not_verified"},400);
 const result=await sheetsCall(env,"record_payment",{application_id:link.reference_id,payment_id:payment.id,reference_id:link.reference_id,amount_paise:Number(payment.amount),webhook_status:"Webhook signature and Razorpay API verified"});
 if(!result||!result.ok)return json({ok:false,error:"sheet_update_failed"},502);
 return json({ok:true,duplicate:!!result.duplicate});
}
async function sheetsCall(env,action,data){
 const r=await fetch(env.GOOGLE_APPS_SCRIPT_URL,{method:"POST",redirect:"follow",headers:{"content-type":"application/json"},body:JSON.stringify({token:env.INTEGRATION_SHARED_SECRET,action,data})});
 const text=await r.text();let obj;try{obj=JSON.parse(text);}catch(_){throw new Error("Apps Script response was not JSON.");}
 if(!r.ok)throw new Error("Apps Script HTTP "+r.status);return obj;
}
async function razorpayFetch(env,method,path,payload){
 const auth=btoa(env.RAZORPAY_KEY_ID+":"+env.RAZORPAY_KEY_SECRET);
 const r=await fetch("https://api.razorpay.com"+path,{method,headers:{authorization:"Basic "+auth,"content-type":"application/json"},...(payload?{body:JSON.stringify(payload)}:{})});
 const text=await r.text();let data;try{data=JSON.parse(text);}catch(_){data={};}
 return {ok:r.ok,status:r.status,data};
}
async function hmacHex(secret,message){
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const signature=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(message));
 return [...new Uint8Array(signature)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
function timingSafeEqual(a,b){if(!a||!b||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
function makeApplicationId(){
 const day=new Date().toISOString().slice(0,10).replace(/-/g,""),bytes=new Uint8Array(8);crypto.getRandomValues(bytes);
 const suffix=[...bytes].map(b=>(b%36).toString(36)).join("").toUpperCase();
 return "RDS-"+day+"-"+suffix;
}
function clean(v,n){return String(v||"").trim().replace(/[<>]/g,"").slice(0,n);}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:JSON_HEADERS});}
function cors(response,request,env){
 const origin=request.headers.get("origin")||"",allowed=(env.ALLOWED_ORIGINS||"").split(",").map(s=>s.trim()).filter(Boolean),h=new Headers(response.headers);
 if(allowed.includes(origin)){h.set("access-control-allow-origin",origin);h.set("vary","Origin");h.set("access-control-allow-methods","GET,POST,OPTIONS");h.set("access-control-allow-headers","Content-Type");}
 h.set("x-content-type-options","nosniff");return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});
}