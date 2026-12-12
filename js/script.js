(() => {
  const $=s=>document.querySelector(s);
  const $$=s=>[...document.querySelectorAll(s)];
  const toggle=$(".menu-toggle"),nav=$(".main-nav");
  if(toggle&&nav){
    toggle.addEventListener("click",()=>{
      const open=nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded",String(open));
      toggle.setAttribute("aria-label",open?"मेन्यू बंद करें":"मेन्यू खोलें");
    });
    $$("a").filter(a=>nav.contains(a)).forEach(a=>a.addEventListener("click",()=>{
      nav.classList.remove("open");toggle.setAttribute("aria-expanded","false");
    }));
    document.addEventListener("keydown",e=>{if(e.key==="Escape"){nav.classList.remove("open");toggle.setAttribute("aria-expanded","false");}});
  }
  const year=$("#year");if(year)year.textContent=new Date().getFullYear();
  const form=$("#consultation-form");
  if(form){
    const steps=$$(".form-step"),prev=$("#prev-step"),next=$("#next-step"),submit=$("#submit-form");
    const bar=$("#progress-bar"),label=$("#step-label"),percent=$("#step-percent"),error=$("#form-error"),result=$("#form-result");
    const apiBase="https://udyam-msme.info-ramjids.workers.dev";
    let current=0,busy=false;
    const names=["चरण 1 / 3 – संपर्क जानकारी","चरण 2 / 3 – व्यवसाय जानकारी","चरण 3 / 3 – शुल्क और सहमति"];
    function setStep(n){
      current=Math.max(0,Math.min(2,n));steps.forEach((s,i)=>s.classList.toggle("active",i===current));
      prev.disabled=current===0;next.hidden=current===2;submit.hidden=current!==2;
      label.textContent=names[current];percent.textContent=Math.round((current+1)/3*100)+"%";bar.style.width=((current+1)/3*100)+"%";error.textContent="";
    }
    function validate(){
      const required=$$("input[required],select[required],textarea[required]",steps[current]);
      for(const el of required){
        if(el.type==="checkbox"&&!el.checked){el.focus();return "कृपया आवश्यक सहमति दें।";}
        if(!el.value.trim()){el.focus();return "कृपया सभी आवश्यक जानकारी भरें।";}
        if(el.name==="mobile_number"&&!/^[6-9][0-9]{9}$/.test(el.value.trim())){el.focus();return "कृपया 10 अंकों का सही मोबाइल नंबर भरें।";}
        if(el.name==="email_address"&&el.value&&!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(el.value)){el.focus();return "ईमेल पता सही format में भरें।";}
      }
      return "";
    }
    next?.addEventListener("click",()=>{const m=validate();if(m){error.textContent=m;return;}setStep(current+1);form.scrollIntoView({behavior:"smooth",block:"start"});});
    prev?.addEventListener("click",()=>setStep(current-1));
    form.addEventListener("submit",async e=>{
      e.preventDefault();if(busy)return;const m=validate();if(m){error.textContent=m;return;}
      const data=Object.fromEntries(new FormData(form).entries());
      data.consent=form.elements.consent.checked&&form.elements.official_ack.checked;delete data.official_ack;
      busy=true;submit.disabled=true;submit.textContent="अनुरोध दर्ज हो रहा है…";error.textContent="";
      try{
        const response=await fetch(apiBase+"/api/applications",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
        const payload=await response.json().catch(()=>({}));
        if(!response.ok||!payload.ok){
          const messages={integration_not_configured:"सुरक्षित Payment/Record integration अभी owner setup की प्रतीक्षा में है। कृपया अभी भुगतान न करें; WhatsApp पर संपर्क करें।",sheet_write_failed:"आपका अनुरोध अभी दर्ज नहीं हो पाया। कृपया पुनः प्रयास करें।",payment_link_creation_failed:"अनुरोध दर्ज हुआ, लेकिन सुरक्षित भुगतान लिंक नहीं बन पाया। WhatsApp पर Application ID के साथ संपर्क करें।"};
          throw new Error(messages[payload.error]||payload.message||"अनुरोध भेजने में समस्या हुई।");
        }
        result.hidden=false;result.textContent="";
        const h=document.createElement("h3");h.textContent="आपका परामर्श अनुरोध दर्ज हो गया है";
        const p=document.createElement("p");p.textContent="आपकी Application ID:";
        const id=document.createElement("div");id.className="application-id";id.textContent=payload.application_id;
        const note=document.createElement("p");note.textContent=payload.message||"भुगतान पेज पर दिखाई गई राशि जांच लें।";
        const link=document.createElement("a");link.className="btn btn-primary";link.href=payload.payment_url;link.target="_blank";link.rel="noopener";link.textContent="Razorpay भुगतान पेज खोलें →";
        const status=document.createElement("a");status.className="btn btn-outline";status.href="application-status.html?application_id="+encodeURIComponent(payload.application_id);status.textContent="Application Status देखें";
        const actions=document.createElement("div");actions.className="result-actions";actions.append(link,status);result.append(h,p,id,note,actions);
        form.hidden=true;result.scrollIntoView({behavior:"smooth",block:"center"});
      }catch(err){error.textContent=err.message||"अनुरोध नहीं भेजा जा सका।";}
      finally{busy=false;submit.disabled=false;submit.textContent="अनुरोध भेजें और आगे बढ़ें →";}
    });
    setStep(0);
  }
  const statusId=$("#application-id");
  if(statusId){
    const params=new URLSearchParams(location.search),id=params.get("application_id"),state=$("#application-state"),verify=$("#payment-verification"),panel=$("#status-result");
    statusId.textContent=id||"Application ID उपलब्ध नहीं";
    if(id){
      fetch("https://udyam-msme.info-ramjids.workers.dev/api/application-status?application_id="+encodeURIComponent(id))
        .then(r=>r.json().then(p=>({ok:r.ok,p}))).then(({ok,p})=>{
          if(!ok||!p.ok)throw new Error("status unavailable");
          state.textContent=p.application_status||"स्थिति उपलब्ध नहीं";
          verify.textContent=p.payment_status==="Paid"?"भुगतान Razorpay से सत्यापित है।":"भुगतान अभी सत्यापित नहीं हुआ है।";
          panel.hidden=false;
        }).catch(()=>{verify.textContent="इस समय server से status प्राप्त नहीं हुआ। बाद में फिर देखें या WhatsApp पर Application ID भेजें।";panel.hidden=false;});
    }
  }
})();