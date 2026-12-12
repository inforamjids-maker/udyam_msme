/**
 * RAMJI DIGITAL SERVICE – UDYAM INFORMATION CONSULTATION DATABASE
 * Database and server-side bridge. It does NOT file or submit Udyam registrations.
 * Run setupDatabase() once, then configure Script Property INTEGRATION_SHARED_SECRET
 * and deploy this script as a Web App. Keep the spreadsheet private.
 */
const SPREADSHEET_ID = "1wz-KWvntubwSKaUH3S2c190AspK8C9P7DeGKiPGhx30";
const APP_SHEET = "CUSTOMER APPLICATIONS";
const PAYMENT_SHEET = "PAYMENT RECORDS";
const STATUS_SHEET = "APPLICATION STATUS";
const DASHBOARD_SHEET = "DASHBOARD";
const SETTINGS_SHEET = "SETTINGS";
const NAVY = "#132861";
const YELLOW = "#FFC400";
const PALE = "#F5F7FA";

function setupDatabase() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const appHeaders = ["Application ID","Submission Date","Customer Name","Mobile Number","Email Address","Business Name","Business Type","Business Activity","Registration Type","State","District","PIN Code","Application Status","Payment Status","Payment Amount","Payment ID","Razorpay Reference","Form Submission Status","Internal Remarks","Last Updated"];
  const payHeaders = ["Transaction ID","Application ID","Payment Gateway","Payment Amount","Payment Status","Razorpay Payment ID","Payment Date","Verification Status","Webhook Status"];
  const first = ss.getSheets()[0];
  if (first && first.getName()==="Sheet1" && !ss.getSheetByName(APP_SHEET)) first.setName(APP_SHEET);

  const app=getOrCreateSheet_(ss,APP_SHEET);
  app.clear(); app.getRange(1,1,1,appHeaders.length).setValues([appHeaders]); styleHeader_(app,1,appHeaders.length);
  app.setFrozenRows(1); app.setTabColor(NAVY); app.getRange("A:A").setNumberFormat("@"); app.getRange("B:B").setNumberFormat("dd-mmm-yyyy hh:mm"); app.getRange("T:T").setNumberFormat("dd-mmm-yyyy hh:mm"); app.getRange("D:D").setNumberFormat("@");
  setWidths_(app,[165,155,180,125,205,190,150,240,190,130,130,95,160,120,120,190,185,175,280,155]); createFilter_(app,appHeaders.length);

  const pay=getOrCreateSheet_(ss,PAYMENT_SHEET);
  pay.clear(); pay.getRange(1,1,1,payHeaders.length).setValues([payHeaders]); styleHeader_(pay,1,payHeaders.length);
  pay.setFrozenRows(1); pay.setTabColor("#16875A"); pay.getRange("D:D").setNumberFormat('"₹"#,##0.00'); pay.getRange("G:G").setNumberFormat("dd-mmm-yyyy hh:mm");
  setWidths_(pay,[190,165,140,140,130,205,170,155,180]); createFilter_(pay,payHeaders.length);

  const statuses=getOrCreateSheet_(ss,STATUS_SHEET);
  statuses.clear();
  statuses.getRange("A1:A10").setValues([["Application Status Options"],["New Application"],["Pending Payment"],["Payment Received"],["Form Submitted"],["Under Review"],["Processing"],["Completed"],["Rejected"],["Cancelled"]]);
  statuses.getRange("C1:C5").setValues([["Payment Status Options"],["Pending"],["Paid"],["Failed"],["Refunded"]]);
  statuses.getRange("E1:E4").setValues([["Form Submission Status Options"],["Not Submitted"],["Submitted"],["Reviewed"]]);
  ["A1","C1","E1"].forEach(a=>{const r=statuses.getRange(a);r.setBackground(NAVY).setFontColor("#FFFFFF").setFontWeight("bold").setWrap(true);});
  statuses.setFrozenRows(1); statuses.setTabColor(YELLOW); statuses.setColumnWidth(1,220); statuses.setColumnWidth(3,210); statuses.setColumnWidth(5,240);
  app.getRange("M2:M5000").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(statuses.getRange("A2:A10"),true).setAllowInvalid(false).build());
  app.getRange("N2:N5000").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(statuses.getRange("C2:C5"),true).setAllowInvalid(false).build());
  app.getRange("R2:R5000").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(statuses.getRange("E2:E4"),true).setAllowInvalid(false).build());

  const dash=getOrCreateSheet_(ss,DASHBOARD_SHEET); dash.clear(); dash.getRange("A1:B1").merge();
  dash.getRange("A1").setValue("RAMJI DIGITAL SERVICE – CONSULTATION DASHBOARD");
  dash.getRange("A1:B1").setBackground(NAVY).setFontColor("#FFFFFF").setFontWeight("bold").setFontSize(14).setHorizontalAlignment("center"); dash.setRowHeight(1,36);
  dash.getRange("A3:B11").setValues([["कुल अनुरोध",""],["भुगतान प्राप्त अनुरोध",""],["लंबित भुगतान",""],["प्रक्रिया में",""],["पूर्ण",""],["रद्द",""],["कुल प्राप्त भुगतान",""],["आज के अनुरोध",""],["इस महीने के अनुरोध",""]]);
  dash.getRange("B3:B11").setFormulas([
    ["=COUNTA('CUSTOMER APPLICATIONS'!A2:A)"],
    ["=COUNTIF('CUSTOMER APPLICATIONS'!N2:N,""Paid"")"],
    ["=COUNTIF('CUSTOMER APPLICATIONS'!N2:N,""Pending"")"],
    ["=COUNTIF('CUSTOMER APPLICATIONS'!M2:M,""Processing"")"],
    ["=COUNTIF('CUSTOMER APPLICATIONS'!M2:M,""Completed"")"],
    ["=COUNTIF('CUSTOMER APPLICATIONS'!M2:M,""Cancelled"")"],
    ["=SUMIF('CUSTOMER APPLICATIONS'!N2:N,""Paid"",'CUSTOMER APPLICATIONS'!O2:O)"],
    ["=COUNTIFS('CUSTOMER APPLICATIONS'!B2:B,"">=""&TODAY(),'CUSTOMER APPLICATIONS'!B2:B,""<""&TODAY()+1)"],
    ["=COUNTIFS('CUSTOMER APPLICATIONS'!B2:B,"">=""&EOMONTH(TODAY(),-1)+1,'CUSTOMER APPLICATIONS'!B2:B,""<""&EOMONTH(TODAY(),0)+1)"]
  ]);
  dash.getRange("A3:A11").setBackground(PALE).setFontWeight("bold").setFontColor(NAVY);
  dash.getRange("B3:B11").setBackground("#FFFFFF").setFontWeight("bold").setFontSize(13);
  dash.getRange("B9").setNumberFormat('"₹"#,##0.00'); dash.getRange("A3:B11").setBorder(true,true,true,true,true,true,"#DDE3EE",SpreadsheetApp.BorderStyle.SOLID);
  dash.getRange("A14:B15").merge(); dash.getRange("A14").setValue("नोट: यह dashboard परामर्श अनुरोध और verified Razorpay payments से अपडेट होगा। Payment Status को स्वयं Paid न करें; केवल सत्यापित webhook/callback इसे अपडेट करे।");
  dash.getRange("A14:B15").setWrap(true).setBackground("#FFF7D6").setFontColor("#5B4A17"); dash.setColumnWidth(1,255); dash.setColumnWidth(2,180); dash.setFrozenRows(1); dash.setTabColor("#2A72D4");

  const settings=getOrCreateSheet_(ss,SETTINGS_SHEET); settings.clear(); settings.getRange("A1:B1").setValues([["Setting","Value"]]); styleHeader_(settings,1,2);
  const rows=[
    ["Brand Name","RAMJI DIGITAL SERVICE"],
    ["Service","Udyam जानकारी एवं व्यवसाय सूचना परामर्श"],
    ["Customer Display Fee (INR)",199],
    ["Current Test Payment Amount (INR)",1],
    ["Static Test Payment Link","https://rzp.io/rzp/ukxzewN4"],
    ["Live Payment Link","OWNER TO PROVIDE / Dynamic API Link"],
    ["WhatsForm","DISCONTINUED – replaced by on-site consultation form"],
    ["GitHub Pages Site","https://inforamjids-maker.github.io/RamjiMS/udyam/"],
    ["Cloudflare Pages Site","https://ramji-udyam.pages.dev/"],
    ["WhatsApp Support","+91 91305 16075"],
    ["Official Udyam Portal","https://udyamregistration.gov.in/"],
    ["Data Warning","Never store Aadhaar, PAN, OTP, UPI PIN, bank account number or IFSC here."],
    ["Legal Boundary","This private information service does not file, submit, modify or process Udyam Registration. Customer uses the official Government portal."],
    ["Integration Status","Database structure prepared; Worker secrets and Web App authorization must be configured by owner."]
  ];
  settings.getRange(2,1,rows.length,2).setValues(rows); settings.getRange(2,1,rows.length,1).setFontWeight("bold").setFontColor(NAVY).setBackground(PALE);
  settings.getRange(1,1,rows.length+1,2).setWrap(true).setVerticalAlignment("middle"); settings.setColumnWidth(1,245); settings.setColumnWidth(2,560); settings.setFrozenRows(1); settings.setTabColor("#6D7B94");
  ss.setActiveSheet(dash); SpreadsheetApp.flush();
  return "Created all five database tabs with headers, validations, formats and dashboard formulas.";
}

function doPost(e) {
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000)) return json_({ok:false,error:"busy"});
  try {
    const body=JSON.parse((e&&e.postData&&e.postData.contents)||"{}");
    const secret=PropertiesService.getScriptProperties().getProperty("INTEGRATION_SHARED_SECRET");
    if(!secret||!body.token||!constantTimeEquals_(String(body.token),String(secret))) return json_({ok:false,error:"unauthorized"});
    const d=body.data||{};
    if(body.action==="create_application") return json_(createApplication_(d));
    if(body.action==="record_payment") return json_(recordPayment_(d));
    if(body.action==="get_application") return json_(getApplication_(d.application_id));
    if(body.action==="health") return json_({ok:true,service:"ramji-udyam-sheets-bridge"});
    return json_({ok:false,error:"unsupported_action"});
  } catch(err) {
    console.error(err&&err.stack?err.stack:err);
    return json_({ok:false,error:"server_error"});
  } finally { lock.releaseLock(); }
}

function createApplication_(d) {
  const req=String(d.request_id||"").trim();
  const cache=CacheService.getScriptCache();
  if(req) {
    const cached=cache.get("request:"+req);
    if(cached) return {ok:true,duplicate:true,application_id:cached,status:"Pending Payment"};
  }
  const appId=String(d.application_id||"").trim();
  if(!/^RDS-[0-9]{8}-[A-Z0-9]{8}$/.test(appId)) return {ok:false,error:"invalid_application_id"};
  const sh=SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(APP_SHEET);
  if(!sh) throw new Error("Run setupDatabase() first.");
  const row=findApplicationRow_(sh,appId);
  if(row>=2) return {ok:true,duplicate:true,application_id:appId,status:"Pending Payment"};
  const now=new Date();
  const activity=[String(d.business_activity||""),String(d.support_topic||"")].filter(Boolean).join(" | ").slice(0,300);
  sh.appendRow([
    appId,now,String(d.customer_name||""),String(d.mobile_number||""),String(d.email_address||""),
    String(d.business_name||""),String(d.business_type||""),activity,"Private Information Consultation",
    String(d.state||""),String(d.district||""),"","Pending Payment","Pending",Number(d.payment_amount_inr||1),
    "",appId,"Submitted","Private information consultation only; no government Udyam filing is performed.",now
  ]);
  if(req) cache.put("request:"+req,appId,21600);
  return {ok:true,application_id:appId,status:"Pending Payment"};
}

function recordPayment_(d) {
  const appId=String(d.application_id||"").trim(),paymentId=String(d.payment_id||"").trim();
  if(!appId||!paymentId) return {ok:false,error:"missing_payment_reference"};
  const ss=SpreadsheetApp.openById(SPREADSHEET_ID),pay=ss.getSheetByName(PAYMENT_SHEET),app=ss.getSheetByName(APP_SHEET);
  if(!pay||!app) throw new Error("Run setupDatabase() first.");
  const last=pay.getLastRow();
  if(last>=2 && pay.getRange(2,6,last-1,1).getDisplayValues().flat().includes(paymentId)) return {ok:true,duplicate:true,payment_id:paymentId};
  const row=findApplicationRow_(app,appId);
  if(row<2) return {ok:false,error:"application_not_found"};
  const amount=Number(d.amount_paise||100)/100,now=new Date();
  pay.appendRow([paymentId,appId,"Razorpay Payment Link",amount,"Paid",paymentId,now,"Verified",String(d.webhook_status||"Verified")]);
  app.getRange(row,13).setValue("Payment Received"); app.getRange(row,14).setValue("Paid"); app.getRange(row,15).setValue(amount);
  app.getRange(row,16).setValue(paymentId); app.getRange(row,17).setValue(String(d.reference_id||appId)); app.getRange(row,20).setValue(now);
  return {ok:true,application_id:appId,payment_id:paymentId,status:"Paid"};
}

function getApplication_(appId) {
  appId=String(appId||"").trim();
  if(!/^RDS-[0-9]{8}-[A-Z0-9]{8}$/.test(appId)) return {ok:false,error:"invalid_application_id"};
  const sh=SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(APP_SHEET);
  if(!sh) throw new Error("Run setupDatabase() first.");
  const row=findApplicationRow_(sh,appId);
  if(row<2) return {ok:false,error:"not_found"};
  const v=sh.getRange(row,1,1,20).getValues()[0];
  return {ok:true,application_id:v[0],submission_date:v[1] instanceof Date?v[1].toISOString():String(v[1]||""),application_status:v[12],payment_status:v[13],payment_amount:v[14],form_submission_status:v[17],last_updated:v[19] instanceof Date?v[19].toISOString():String(v[19]||"")};
}
function findApplicationRow_(sh,id) {
  const last=sh.getLastRow(); if(last<2)return -1;
  const found=sh.getRange(2,1,last-1,1).createTextFinder(id).matchEntireCell(true).findNext();
  return found?found.getRow():-1;
}
function getOrCreateSheet_(ss,name){return ss.getSheetByName(name)||ss.insertSheet(name);}
function styleHeader_(sh,row,cols){sh.getRange(row,1,1,cols).setBackground(NAVY).setFontColor("#FFFFFF").setFontWeight("bold").setWrap(true).setVerticalAlignment("middle");sh.setRowHeight(row,34);}
function createFilter_(sh,cols){const old=sh.getFilter();if(old)old.remove();sh.getRange(1,1,Math.max(2,sh.getMaxRows()),cols).createFilter();}
function setWidths_(sh,widths){widths.forEach((w,i)=>sh.setColumnWidth(i+1,w));}
function json_(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
function constantTimeEquals_(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
