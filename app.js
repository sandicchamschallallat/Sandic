/* تشخيص: يُظهر أي خطأ تحميل بدل صفحة فارغة */
(function(){
 function box(msg){
  let b=document.getElementById("fatal");
  if(!b){b=document.createElement("div");b.id="fatal";b.style.cssText="margin:12px;padding:12px;border-radius:12px;background:#fdecec;color:#a82f36;font-size:14px;direction:rtl;line-height:1.7";document.body.prepend(b)}
  b.textContent=msg;
 }
 window.addEventListener("error",e=>box("خطأ في التطبيق: "+(e.message||"")+(e.filename?" ("+e.filename.split("/").pop()+":"+e.lineno+")":"")));
 window.addEventListener("unhandledrejection",e=>box("خطأ: "+((e.reason&&e.reason.message)||e.reason)));
 if(typeof supabase==="undefined")box("تعذر تحميل مكتبة Supabase. تحقق من الاتصال بالإنترنت، أو عطّل مانع الإعلانات والترجمة التلقائية، ثم أعد تحميل الصفحة.");
 setTimeout(()=>{
  const seen=["login","ownerApp","staffApp"].some(i=>{const el=document.getElementById(i);return el&&!el.hidden});
  if(!seen&&!document.getElementById("fatal"))box("لم تظهر الواجهة بعد. أعد تحميل الصفحة. وإن بقيت المشكلة فأرسل لي هذه الرسالة مع صورة.");
 },5000);
})();

// ضع هنا بيانات مشروعك من Supabase > Project Settings > API (المفتاح anon عام ومحمي بقواعد RLS)
const SUPABASE_URL="https://jhejytqldelakzpcuzlf.supabase.co";
const SUPABASE_KEY="sb_publishable_m7XJK7jc9ved_4GY9rCQng_kjJ7KoxO";
const DOMAIN="shams-chlalat.app"; // يطابق DOMAIN في admin/create-accounts.mjs

const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
const $=id=>document.getElementById(id);
const money=n=>{n=Number(n)||0;return (n<0?"−":"")+Math.abs(n).toLocaleString("fr-FR")+" د.م"};
const ok=r=>{if(r.error)throw r.error;return r.data};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const say=t=>$("status").textContent=t;
const MONTHS=["يناير","فبراير","مارس","أبريل","ماي","يونيو","يوليوز","غشت","شتنبر","أكتوبر","نونبر","دجنبر"];
const mLabel=k=>{const [y,m]=k.split("-");return MONTHS[m-1]+" "+y};
function monthList(){const out=[],d=new Date(),ey=d.getFullYear(),em=d.getMonth()+1;let y=2024,m=8;
 while(y<ey||(y===ey&&m<=em)){out.push(`${y}-${String(m).padStart(2,"0")}`);if(++m>12){m=1;y++}}return out}
async function run(fn){try{await fn()}catch(e){say("خطأ: "+(e.message||e)+" — تحقق من الاتصال وحاول مجدداً.")}}

let monthKey="",flats=[],S={fee:100,notes:"",paid:new Set(),locked:new Set(),expenses:[]},curUser=null,curRole="";
const ROLE_AR={syndic:"السانديك",deputy:"نائب السانديك",admin:"المسؤول",owner:"مالك"};
let syndicName="",remRows=[],isAdmin=false,expFrom=null,expTo=null,expLocked=false;
function setWho(name,tail){$("who").textContent=[name,tail].filter(Boolean).join(" — ")}

/* ---------- الدخول والأدوار ---------- */
function show(which){
 const bt=document.getElementById("boot");if(bt)bt.hidden=true;
 $("login").hidden=which!=="login";$("ownerApp").hidden=which!=="owner";$("staffApp").hidden=which!=="staff";
 $("logout").hidden=which==="login";$("changePw").hidden=which==="login";
 if(which==="login")$("pwMain").hidden=true;
}
$("changePw").addEventListener("click",()=>{$("pwMain").hidden=!$("pwMain").hidden;$("pwMsg").textContent="";if(!$("pwMain").hidden)$("newPw").focus()});
$("cancelPw").addEventListener("click",()=>{$("pwMain").hidden=true});
$("savePw").addEventListener("click",async()=>{
 const a=$("newPw").value,b=$("newPw2").value,m=$("pwMsg");
 if(a.length<6){m.textContent="كلمة المرور قصيرة: 6 أحرف على الأقل.";return}
 if(a!==b){m.textContent="كلمتا المرور غير متطابقتين.";return}
 const {error}=await sb.auth.updateUser({password:a});
 if(error){m.textContent=/different/i.test(error.message)?"اختر كلمة مرور مختلفة عن الحالية.":"تعذر الحفظ: "+error.message;return}
 $("newPw").value="";$("newPw2").value="";m.textContent="تم تغيير كلمة المرور. استعملها في الدخول القادم.";
});
$("loginBtn").addEventListener("click",async()=>{
 $("loginErr").textContent="";
 const raw=$("email").value.trim(),email=raw.includes("@")?raw:raw.replace(/\s/g,"").toLowerCase()+"@"+DOMAIN;
 const {error}=await sb.auth.signInWithPassword({email,password:$("password").value});
 if(error)$("loginErr").textContent="اسم الدخول أو كلمة المرور غير صحيحة.";
});
$("password").addEventListener("keydown",e=>{if(e.key==="Enter")$("loginBtn").click()});
$("logout").addEventListener("click",async()=>{
 try{await sb.auth.signOut({scope:"local"})}catch(_){}
 curUser=null;$("who").textContent="";show("login");
});
async function route(session){
 if(!session){curUser=null;$("who").textContent="";show("login");return}
 if(curUser===session.user.id)return;
 curUser=session.user.id;
 try{
  const p=ok(await sb.from("profiles").select("*").eq("id",curUser).maybeSingle());
  if(p&&p.role==="owner"){show("owner");curRole="owner";
   const f=ok(await sb.from("flats").select("building,number,owner_name").eq("id",p.flat_id).single());
   setWho(f.owner_name||"مالك","شقة "+f.building+f.number);
   try{await renderAccount(p.flat_id,$("ownerBox"))}catch(e){$("ownerBox").innerHTML='<p class="note err">تعذر تحميل الحساب: '+esc(e.message||e)+'</p>'}
   await loadFund($("fundOwner"))}
  else if(p&&(p.role==="syndic"||p.role==="deputy"||p.role==="admin")){show("staff");curRole=p.role;applyAdminMode(p.role==="admin");setWho(p.full_name,ROLE_AR[p.role]);try{await initStaff()}catch(e){console.error(e);say("تعذر تحميل بعض البيانات: "+(e.message||e))}}
  else{try{await sb.auth.signOut({scope:"local"})}catch(_){}curUser=null;show("login");$("loginErr").textContent="هذا الحساب غير مفعّل. اتصل بالمسؤول."}
 }catch(e){try{await sb.auth.signOut({scope:"local"})}catch(_){}curUser=null;show("login");$("loginErr").textContent="تعذر التحميل: "+(e.message||e)}
}
sb.auth.onAuthStateChange((ev,s)=>{if(["INITIAL_SESSION","SIGNED_IN","SIGNED_OUT"].includes(ev))setTimeout(()=>route(s),0)});

/* ---------- الصندوق ---------- */
async function loadFund(box){
 let rows;try{rows=ok(await sb.rpc("monthly_summary"))}catch(e){console.error(e);box.innerHTML='<p class="note err">تعذر تحميل الصندوق: '+esc((e.message||e)+(e.hint?" — "+e.hint:""))+'</p>';return}
 const last=rows[rows.length-1];
 let ti=null;try{ti=ok(await sb.rpc("total_income"))[0]}catch(e){console.error(e)}
 box.innerHTML=`<div class="grid" style="margin-bottom:12px"><div class="stat ${last&&Number(last.fund)<0?"neg":"green"}"><small>الصندوق الحالي</small><strong>${money(last?last.fund:0)}</strong></div>${ti?`<div class="stat"><small>مجموع المداخيل (كل الأشهر بما فيها المسبقة)</small><strong>${money(ti.total)}</strong><small>منها مسبقة: ${money(ti.prepaid)} — ${ti.payments} مساهمة</small></div>`:""}</div>
 <div class="table-wrap"><table><thead><tr><th>الشهر</th><th>مجموع المصاريف</th><th>رصيد الشهر</th><th>الصندوق المراكم</th></tr></thead><tbody>${
 rows.slice().reverse().map(r=>`<tr><td>${mLabel(r.month)}</td><td>${money(r.expenses)}</td><td style="color:${Number(r.balance)<0?"var(--red)":"var(--green)"}">${money(r.balance)}</td><td class="total" style="color:${Number(r.fund)<0?"var(--red)":"var(--green)"}">${money(r.fund)}</td></tr>`).join("")}</tbody></table></div>
 <p class="note">الصندوق = مجموع أرصدة الأشهر السابقة (المداخيل ناقص المصاريف) يُضاف كل شهر إلى الذي يليه.</p>`;
}
$("refreshFund").addEventListener("click",()=>run(()=>loadFund($("fundStaff"))));

/* ---------- حساب شقة (للمالك، ولعرض السانديك) ---------- */
async function renderAccount(flatId,box){
 box.textContent="جارٍ التحميل...";
 const [f,p,r]=await Promise.all([
  sb.from("flats").select("*").eq("id",flatId).single().then(ok),
  sb.from("flat_payments").select("month").eq("flat_id",flatId).then(ok),
  sb.from("month_records").select("month,fee").order("month").then(ok)]);
 const paid=new Set(p.map(x=>x.month)),fees=Object.fromEntries(r.map(x=>[x.month,Number(x.fee)]));
 const first=p.length?p.map(x=>x.month).sort()[0]:null;
 let last=100,due=0,n=0;const cards=[];
 monthList().forEach(k=>{
  if(fees[k]!=null)last=fees[k];
  const fee=fees[k]??last,isPaid=paid.has(k);
  if(!first||k<first){cards.push(`<div class="mcard na"><b>${mLabel(k)}</b><span>${money(fee)}</span><span>غير مطالَب (قبل أول مساهمة)</span></div>`);return}
  if(!isPaid){due+=fee;n++}
  cards.push(`<div class="mcard ${isPaid?"paid":"unpaid"}"><b>${mLabel(k)}</b><span>${money(fee)}</span><span>${isPaid?"مؤدى ✓":"غير مؤدى ✗"}</span></div>`);
 });
 box.innerHTML=`<p><b>العمارة ${esc(f.building)} — الشقة ${f.number}</b>${f.owner_name?" — "+esc(f.owner_name):""}</p>
 <div class="grid" style="margin-bottom:12px">
 <div class="stat ${n?"":"green"}"><small>الأشهر غير المؤداة</small><strong>${n}</strong></div>
 <div class="stat"><small>المبلغ المتبقي</small><strong style="color:${due?"var(--red)":"var(--green)"}">${money(due)}</strong></div></div>
 <div class="mgrid">${cards.reverse().join("")}</div>`;
}

/* ---------- السانديك ونائبه ---------- */
function applyLocks(){
 const set=(el,on)=>on?el.setAttribute("inert",""):el.removeAttribute("inert");
 [$("fee"),$("notes"),$("markAllPaid"),$("clearAllPaid"),$("flatsBox"),$("gridTable")].forEach(el=>set(el,isAdmin));
 [$("fixedRows").closest(".table-wrap"),$("variableRows").closest(".table-wrap"),$("newExpenseName").closest(".inline"),$("expActionsFixed"),$("expActionsVar")]
  .forEach(el=>set(el,isAdmin||expLocked));
 $("archiveBanner").hidden=!expLocked;
 if(expLocked)$("archiveBanner").innerHTML="<b>مصاريف مغلقة:</b> مصاريف الأشهر من "+esc(mLabel(expFrom))+" إلى "+esc(mLabel(expTo))+" للقراءة فقط.";
}
function applyAdminMode(on){
 isAdmin=on;
 $("journalPanel").hidden=!on;$("adminBanner").hidden=!on;
 applyLocks();
}
let jLimit=100;
async function loadJournal(){
 const rows=ok(await sb.from("journal").select("*").order("id",{ascending:false}).limit(jLimit));
 $("journalBox").innerHTML='<div class="table-wrap"><table><thead><tr><th>التاريخ</th><th>المستخدم</th><th>العملية</th></tr></thead><tbody>'+
  (rows.map(r=>`<tr><td style="white-space:nowrap">${esc(new Date(r.at).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"}))}</td><td>${esc(r.actor_name||"")} <small>${esc(r.actor_role?ROLE_AR[r.actor_role]||r.actor_role:"النظام")}</small></td><td>${esc(r.action)}</td></tr>`).join("")||'<tr><td colspan="3">لا توجد عمليات بعد.</td></tr>')+
  '</tbody></table></div>';
 $("journalMore").hidden=rows.length<jLimit;
}
$("journalRefresh").addEventListener("click",()=>run(loadJournal));
$("journalMore").addEventListener("click",()=>run(()=>{jLimit+=100;return loadJournal()}));
async function initStaff(){
 flats=ok(await sb.from("flats").select("*").order("building").order("number"));
 fillFlatPick();await loadStaffNames();
 const d=new Date(),cur=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
 $("month").max=cur;if(!$("month").value)$("month").value=cur;
 await loadMonth();
 await initGrid();
 await loadFund($("fundStaff"));
 if(isAdmin){jLimit=100;await loadJournal()}
 try{await loadReminders()}catch(e){console.error(e)}
 if(flats.length)await renderAccount(flats[0].id,$("flatAccount"));
}
function fillFlatPick(){
 const v=$("flatPick").value;
 $("flatPick").innerHTML=flats.map(f=>`<option value="${f.id}">${esc(f.building)}${f.number}${f.owner_name?" — "+esc(f.owner_name):""}</option>`).join("");
 if(v)$("flatPick").value=v;
 const f=flats.find(x=>String(x.id)===$("flatPick").value);$("ownerName").value=f?f.owner_name:"";
}
$("saveOwner").addEventListener("click",()=>run(async()=>{
 const id=Number($("flatPick").value),f=flats.find(x=>x.id===id);if(!f)return;
 const name=$("ownerName").value.trim();
 ok(await sb.from("flats").update({owner_name:name}).eq("id",id));
 f.owner_name=name;fillFlatPick();renderFlats();await renderAccount(id,$("flatAccount"));$("nameMsg").textContent="تم حفظ اسم المالك.";
}));
async function loadStaffNames(){
 const rows=ok(await sb.from("profiles").select("id,role,full_name").in("role",isAdmin?["syndic","deputy","admin"]:["syndic","deputy"]).order("role",{ascending:false}));
 syndicName=(rows.find(r=>r.role==="syndic")||{}).full_name||"";
 $("staffNames").innerHTML=rows.map(r=>`<div><label for="sn-${r.id}">${r.role==="syndic"?"اسم السانديك":r.role==="deputy"?"اسم نائب السانديك":"اسم المسؤول"}</label><input id="sn-${r.id}" data-id="${r.id}" data-role="${r.role}" value="${esc(r.full_name||"")}">${isAdmin&&r.id!==curUser?`<button class="secondary" style="margin-top:6px" data-reset="${r.id}">إعادة تعيين كلمة المرور</button>`:""}</div>`).join("");
}
$("staffNames").addEventListener("click",e=>{
 const b=e.target.closest("[data-reset]");if(!b)return;
 run(async()=>{
  if(!confirm("إنشاء كلمة مرور جديدة لهذا الحساب؟ ستتوقف كلمة المرور القديمة."))return;
  $("staffNameMsg").textContent="جارٍ الإنشاء...";
  const {data,error}=await sb.functions.invoke("reset-password",{body:{user_id:b.dataset.reset}});
  if(error||!data||data.error){let msg=(data&&data.error)||"";if(error){try{msg=(await error.context.json()).error}catch(_){msg=error.message}}
   $("staffNameMsg").textContent="تعذر الإنشاء: "+msg;return}
  $("staffNameMsg").innerHTML='كلمة المرور الجديدة: <bdi dir="ltr" class="total">'+esc(data.password)+'</bdi> — سلّمها لصاحب الحساب.';
 });
});
$("staffNames").addEventListener("change",e=>{const i=e.target.closest("input");if(!i)return;run(async()=>{
 const name=i.value.trim();
 ok(await sb.from("profiles").update({full_name:name}).eq("id",i.dataset.id));
 if(i.dataset.role==="syndic")syndicName=name;
 if(i.dataset.id===curUser)setWho(name,ROLE_AR[curRole]);
 $("staffNameMsg").textContent="تم حفظ الاسم.";
})});
$("flatPick").addEventListener("change",()=>{$("pwResult").textContent="";$("nameMsg").textContent="";
 const f=flats.find(x=>String(x.id)===$("flatPick").value);$("ownerName").value=f?f.owner_name:"";run(()=>renderAccount($("flatPick").value,$("flatAccount")))});
$("resetPw").addEventListener("click",()=>run(async()=>{
 const id=Number($("flatPick").value),f=flats.find(x=>x.id===id);
 if(!f||!confirm("إنشاء كلمة مرور جديدة للشقة "+f.building+f.number+"؟ ستتوقف كلمة المرور القديمة."))return;
 $("pwResult").textContent="جارٍ الإنشاء...";
 const {data,error}=await sb.functions.invoke("reset-password",{body:{flat_id:id}});
 if(error||!data||data.error){
  let msg=(data&&data.error)||"";
  if(error){try{msg=(await error.context.json()).error}catch(_){msg=error.message}}
  $("pwResult").textContent="تعذر الإنشاء: "+msg;return}
 $("pwResult").innerHTML='اسم الدخول: <bdi dir="ltr">'+esc(f.building)+f.number+'</bdi> — كلمة المرور الجديدة: <bdi dir="ltr">'+esc(data.password)+'</bdi>';
}));

async function createMonth(){
 const prev=ok(await sb.from("month_records").select("*").lt("month",monthKey).order("month",{ascending:false}).limit(1).maybeSingle());
 ok(await sb.from("month_records").insert({month:monthKey,fee:prev?prev.fee:100}));
 if(prev){
  const ex=ok(await sb.from("expenses").select("name,amount,kind").eq("month",prev.month));
  if(ex.length)ok(await sb.from("expenses").insert(ex.map(e=>({name:e.name,kind:e.kind,amount:e.kind==="variable"?0:e.amount,month:monthKey}))));
 }
}
async function loadMonth(){
 monthKey=$("month").value;if(!monthKey)return;
 say("جارٍ التحميل...");
 let m=ok(await sb.from("month_records").select("*").eq("month",monthKey).maybeSingle());
 if(!m&&isAdmin){say("هذا الشهر لم يفتحه السانديك بعد.");m={fee:100,notes:""}}
 else if(!m){await createMonth();m=ok(await sb.from("month_records").select("*").eq("month",monthKey).single());}
 const [p,e]=await Promise.all([
  sb.from("flat_payments").select("*").eq("month",monthKey).then(ok),
  sb.from("expenses").select("*").eq("month",monthKey).order("id").then(ok)]);
 S={fee:Number(m.fee),notes:m.notes||"",paid:new Set(p.map(x=>x.flat_id)),locked:new Set(p.filter(x=>x.locked).map(x=>x.flat_id)),expenses:e};
 try{const fr=ok(await sb.rpc("monthly_summary")),bf=fr.filter(r=>r.month<monthKey);S.prevFund=bf.length?Number(bf[bf.length-1].fund):0}catch(e){console.error(e);S.prevFund=0}
 $("fee").value=S.fee;$("notes").value=S.notes;
 try{const r=ok(await sb.from("app_settings").select("key,value").in("key",["expenses_lock_from","expenses_lock_to"]));
  expFrom=(r.find(x=>x.key==="expenses_lock_from")||{}).value||null;expTo=(r.find(x=>x.key==="expenses_lock_to")||{}).value||null}catch(e){expFrom=expTo=null}
 expLocked=!!(expFrom&&expTo&&monthKey>=expFrom&&monthKey<=expTo);applyLocks();
 renderFlats();renderExpenses();renderTotals();say("");
}
$("month").addEventListener("change",()=>run(loadMonth));
$("fee").addEventListener("change",()=>run(async()=>{
 S.fee=Math.max(0,Number($("fee").value)||0);
 ok(await sb.from("month_records").update({fee:S.fee}).eq("month",monthKey));renderFlats();renderTotals();say("تم الحفظ.");}));
$("notes").addEventListener("change",()=>run(async()=>{
 ok(await sb.from("month_records").update({notes:$("notes").value}).eq("month",monthKey));say("تم حفظ الملاحظات.");}));

/* ---------- الشقق ---------- */
function renderFlats(){
 const box=$("flatsBox");box.innerHTML="";const by={};
 flats.forEach(f=>(by[f.building]??=[]).push(f));
 Object.keys(by).forEach(code=>{
  const list=by[code],n=list.filter(f=>S.paid.has(f.id)).length,div=document.createElement("div");
  div.className="bld";
  div.innerHTML=`<h3>عمارة ${esc(code)} <small>${n}/${list.length} مؤدية — ${money(n*S.fee)}</small></h3><div class="chips">${
   list.map(f=>{const p=S.paid.has(f.id),lk=S.locked.has(f.id);return `<button class="chip ${p?"paid":"unpaid"}" data-id="${f.id}" aria-pressed="${p}" ${lk?"disabled":""} title="${esc(f.owner_name)}${lk?" — مساهمة مثبتة":""}">${f.number} ${p?"✓":"✗"}${lk?"🔒":""}</button>`}).join("")}</div>`;
  box.appendChild(div);
 });
}
$("flatsBox").addEventListener("click",e=>{const b=e.target.closest(".chip");if(b)run(()=>togglePaid(Number(b.dataset.id)))});
async function togglePaid(id){
 if(S.locked.has(id)){say("هذه المساهمة مثبتة ولا يمكن تغييرها.");return}
 if(S.paid.has(id)){ok(await sb.from("flat_payments").delete().eq("flat_id",id).eq("month",monthKey));S.paid.delete(id)}
 else{ok(await sb.from("flat_payments").insert({flat_id:id,month:monthKey}));S.paid.add(id)}
 renderFlats();renderTotals();
}
async function setAll(full){
 if(full){ok(await sb.from("flat_payments").upsert(flats.map(f=>({flat_id:f.id,month:monthKey})),{ignoreDuplicates:true}));S.paid=new Set(flats.map(f=>f.id))}
 else{ok(await sb.from("flat_payments").delete().eq("month",monthKey).eq("locked",false));S.paid=new Set(S.locked)}
 renderFlats();renderTotals();say(full?"تم تحديد جميع الشقق مؤدية.":"تم إلغاء أداء جميع الشقق.");
}
$("markAllPaid").addEventListener("click",()=>{if(confirm("تحديد جميع الشقق مؤدية لهذا الشهر؟"))run(()=>setAll(true))});
$("clearAllPaid").addEventListener("click",()=>{if(confirm("إلغاء أداء جميع الشقق لهذا الشهر؟"))run(()=>setAll(false))});

/* ---------- رسائل التذكير ---------- */
async function fetchAllPayments(){
 const out=[];
 for(let from=0;;from+=1000){const r=ok(await sb.from("flat_payments").select("flat_id,month").range(from,from+999));out.push(...r);if(r.length<1000)break}
 return out;
}
async function loadReminders(){
 const [pay,recs]=await Promise.all([fetchAllPayments(),sb.from("month_records").select("month,fee").order("month").then(ok)]);
 const paid=new Set(pay.map(x=>x.flat_id+"|"+x.month)),fees=Object.fromEntries(recs.map(x=>[x.month,Number(x.fee)]));
 const months=monthList(),fee={};let last=100;
 months.forEach(m=>{if(fees[m]!=null)last=fees[m];fee[m]=fees[m]??last});
 const min=Math.max(2,Math.floor(Number($("remMin").value))||2);
 const everPaid=new Set(pay.map(x=>x.flat_id)),neverPaid=flats.filter(f=>!everPaid.has(f.id)).length;
 const firstPaid={};pay.forEach(x=>{if(!firstPaid[x.flat_id]||x.month<firstPaid[x.flat_id])firstPaid[x.flat_id]=x.month});
 remRows=flats.filter(f=>everPaid.has(f.id)).map(f=>{const un=months.filter(m=>m>=firstPaid[f.id]&&!paid.has(f.id+"|"+m));return{f,un,due:un.reduce((s,m)=>s+fee[m],0)}})
  .filter(r=>r.un.length>=min)
  .sort((a,b)=>b.un.length-a.un.length||a.f.building.localeCompare(b.f.building)||a.f.number-b.f.number);
 $("remRows").innerHTML=remRows.map(r=>`<tr><td>${esc(r.f.building)}${r.f.number}</td>
  <td><input data-nm="${r.f.id}" value="${esc(r.f.owner_name)}" placeholder="اكتب اسم المالك" aria-label="اسم مالك الشقة ${esc(r.f.building)}${r.f.number}"></td>
  <td>${r.un.length}</td><td class="total" style="color:var(--red)">${money(r.due)}</td>
  <td class="no-print"><button class="secondary" data-pr="${r.f.id}">طباعة</button></td></tr>`).join("")||'<tr><td colspan="5">لا يوجد متأخرون بهذا الشرط.</td></tr>';
 $("remSummary").textContent=remRows.length+" شقة متأخرة، مجموع المتأخرات "+money(remRows.reduce((s,r)=>s+r.due,0))+" (حتى "+mLabel(months[months.length-1])+"). استُثنيت "+neverPaid+" شقة لم تؤدِّ ولو مرة (غالباً فارغة)، ولا تُحسب أشهر ما قبل أول مساهمة لكل شقة.";
}
function dateAr(){const d=new Date();return d.getDate()+" "+MONTHS[d.getMonth()]+" "+d.getFullYear()}
function letterHtml(r){
 const f=r.f,code=esc(f.building)+f.number,name=(f.owner_name||"").trim();
 return `<div class="letter">
 <div class="lh"><div><b>إقامة شمس الشلالات</b><br>اتحاد الملاك المشتركين — وكيل الاتحاد (السانديك)</div><div>التاريخ: ${dateAr()}</div></div>
 <div class="lt">رسالة مضمونة مع إشعار بالتوصل</div>
 <h3>إنذار بأداء المساهمات المستحقة في التكاليف المشتركة</h3>
 <p>إلى السيد(ة): <b>${name?esc(name):"……………………………………"}</b> — العمارة ${esc(f.building)}، الشقة رقم <b>${f.number}</b> (${code})</p>
 <p>الموضوع: إنذار بالأداء طبقاً للمادة 25 من القانون رقم 18.00 المتعلق بنظام الملكية المشتركة للعقارات المبنية.</p>
 <p>تحية طيبة وبعد،</p>
 <p>بناءً على القانون رقم 18.00 كما تم تغييره وتتميمه (ولا سيما بالقانون رقم 106.12)، وعلى المادة 36 منه التي تُلزم كل مالك مشترك بالمساهمة في تكاليف حفظ الأجزاء المشتركة وصيانتها وتسييرها وفي تكاليف الخدمات الجماعية؛</p>
 <p>وحيث إن حسابات اتحاد الملاك، حسب آخر تحديث لها بتاريخ ${dateAr()}، لا تُظهر أداءكم للمساهمة عن <b>${r.un.length}</b> شهراً، وهي:</p>
 <div class="lm">${r.un.map(m=>`<span>${esc(mLabel(m))}</span>`).join("")}</div>
 <p>وحيث إن المبلغ الإجمالي المستحق في ذمتكم هو <b>${money(r.due)}</b>؛</p>
 <p>فإننا ننذركم بأداء هذا المبلغ داخل أجل ثلاثين (30) يوماً ابتداءً من اليوم الموالي لتاريخ تبليغكم هذا الإنذار، وتسليمه لوكيل الاتحاد مقابل وصل.</p>
 <p>وتجدر الإشارة إلى أنه، طبقاً للمادة 25، إذا ظل هذا الإنذار بدون جدوى بعد انصرام الأجل المذكور، تصبح باقي المساهمات التي لم يحل أجلها مستحقة فوراً، ويباشر وكيل الاتحاد مسطرة الأمر بالأداء أمام رئيس المحكمة الابتدائية وفق المادتين 25 مكرر و36 مكرر، ويكون الأمر مشمولاً بالنفاذ المعجل. كما يمكن للاتحاد اللجوء إلى الرهن الجبري على الجزء المفرز طبقاً للمادتين 40 و40 مكرر 1، والاستفادة من حق الامتياز المقرر في المادة 41. ونذكّركم كذلك بأن عدم أداء الواجبات المتعلقة بالتكاليف المشتركة يترتب عنه عدم قبول حضوركم اجتماع الجمع العام (المادة 16 مكرر 4).</p>
 <p>وحرصاً على التسوية الودية قبل اللجوء إلى القضاء، نرجو منكم المبادرة إلى الأداء. وإن كنتم قد أدّيتم المبلغ فعلاً فيرجى الإدلاء بالوصل لتصحيح الحساب.</p>
 <div class="ls"><div>وكيل الاتحاد (السانديك): <b>${syndicName?esc(syndicName):"……………………"}</b></div><div>التوقيع والخاتم:<br><br></div></div>
 </div>`;
}
function clearLetters(){document.body.classList.remove("has-letters");$("letters").innerHTML=""}
function printLetters(rows){
 if(!rows.length)return;
 $("letters").innerHTML=rows.map(letterHtml).join("");
 document.body.classList.add("has-letters");
 window.print();
}
window.addEventListener("afterprint",clearLetters);
$("remRefresh").addEventListener("click",()=>run(loadReminders));
$("remMin").addEventListener("change",()=>run(loadReminders));
$("remPrintAll").addEventListener("click",()=>run(async()=>{await loadReminders();printLetters(remRows)}));
$("remRows").addEventListener("click",e=>{const b=e.target.closest("[data-pr]");if(!b)return;
 run(async()=>{const id=Number(b.dataset.pr);await loadReminders();const r=remRows.find(x=>x.f.id===id);if(r)printLetters([r]);else say("هذه الشقة لم تعد متأخرة.")})});
$("remRows").addEventListener("change",e=>{const i=e.target.closest("[data-nm]");if(!i)return;
 const f=flats.find(x=>x.id===Number(i.dataset.nm));if(!f)return;
 const v=i.value.trim();f.owner_name=v;
 run(async()=>{ok(await sb.from("flats").update({owner_name:v}).eq("id",f.id));fillFlatPick();renderFlats();say("تم حفظ اسم المالك.")})});

/* ---------- جدول السنة ---------- */
let gridPaid=new Set(),gridLocked=new Set();
function seasonMonths(y){const out=[];for(let i=0;i<12;i++){const m=8+i,yy=m>12?y+1:y,mm=m>12?m-12:m;out.push(`${yy}-${String(mm).padStart(2,"0")}`)}return out}
async function initGrid(){
 $("gridBld").innerHTML=[...new Set(flats.map(f=>f.building))].map(c=>`<option>${esc(c)}</option>`).join("");
 const d=new Date(),cur=d.getMonth()+1>=8?d.getFullYear():d.getFullYear()-1;let o="";
 for(let y=2024;y<=2034;y++)o+=`<option value="${y}">${MONTHS[7]} ${y} — ${MONTHS[6]} ${y+1}</option>`;
 $("gridSeason").innerHTML=o;$("gridSeason").value=cur;await loadGrid();
}
async function loadGrid(){
 const code=$("gridBld").value,months=seasonMonths(Number($("gridSeason").value));
 const ids=flats.filter(f=>f.building===code).map(f=>f.id);
 const p=ok(await sb.from("flat_payments").select("*").in("flat_id",ids).in("month",months));
 gridPaid=new Set(p.map(x=>x.flat_id+"|"+x.month));gridLocked=new Set(p.filter(x=>x.locked).map(x=>x.flat_id+"|"+x.month));renderGrid();
}
function renderGrid(){
 const code=$("gridBld").value,months=seasonMonths(Number($("gridSeason").value)),list=flats.filter(f=>f.building===code);
 let h=`<thead><tr><th>الشقة</th>${months.map(m=>`<th>${MONTHS[+m.slice(5)-1]}</th>`).join("")}<th>السنة</th></tr></thead><tbody>`;
 list.forEach(f=>{
  const n=months.filter(m=>gridPaid.has(f.id+"|"+m)).length;
  h+=`<tr><th scope="row">${esc(code)}${f.number}</th>${months.map(m=>{const p=gridPaid.has(f.id+"|"+m),lk=gridLocked.has(f.id+"|"+m);
   return `<td><button class="chip ${p?"paid":"unpaid"}" data-f="${f.id}" data-m="${m}" aria-pressed="${p}" ${lk?"disabled":""} aria-label="${esc(code)}${f.number} ${mLabel(m)}${lk?" مثبتة":""}">${p?"✓":"✗"}${lk?"🔒":""}</button></td>`}).join("")}<td><button class="secondary" data-row="${f.id}">${n}/12 — الكل</button></td></tr>`;
 });
 h+=`</tbody><tfoot><tr><td class="total">المؤدية</td>${months.map(m=>`<td class="total">${list.filter(f=>gridPaid.has(f.id+"|"+m)).length}/${list.length}</td>`).join("")}<td></td></tr></tfoot>`;
 $("gridTable").innerHTML=h;
}
function syncCell(id,m,paid){
 paid?gridPaid.add(id+"|"+m):gridPaid.delete(id+"|"+m);
 if(m===monthKey)paid?S.paid.add(id):S.paid.delete(id);
}
$("gridBld").addEventListener("change",()=>run(loadGrid));
$("gridSeason").addEventListener("change",()=>run(loadGrid));
$("gridTable").addEventListener("click",e=>{
 const c=e.target.closest(".chip"),r=e.target.closest("[data-row]");
 if(c)run(async()=>{
  const id=Number(c.dataset.f),m=c.dataset.m,was=gridPaid.has(id+"|"+m);
  if(gridLocked.has(id+"|"+m)){say("هذه المساهمة مثبتة ولا يمكن تغييرها.");return}
  if(was)ok(await sb.from("flat_payments").delete().eq("flat_id",id).eq("month",m));
  else ok(await sb.from("flat_payments").insert({flat_id:id,month:m}));
  syncCell(id,m,!was);renderGrid();renderFlats();renderTotals();
 });
 if(r)run(async()=>{
  const id=Number(r.dataset.row),months=seasonMonths(Number($("gridSeason").value)).filter(m=>!gridLocked.has(id+"|"+m));
  if(!months.length){say("كل أشهر هذه الشقة مثبتة.");return}
  const all=months.every(m=>gridPaid.has(id+"|"+m));
  if(all)ok(await sb.from("flat_payments").delete().eq("flat_id",id).in("month",months));
  else ok(await sb.from("flat_payments").upsert(months.map(m=>({flat_id:id,month:m})),{ignoreDuplicates:true}));
  months.forEach(m=>syncCell(id,m,!all));renderGrid();renderFlats();renderTotals();
 });
});

/* ---------- المصاريف ---------- */
function renderExpenses(){
 const fixedBody=$("fixedRows"),varBody=$("variableRows");fixedBody.innerHTML="";varBody.innerHTML="";
 S.expenses.forEach(e=>{
  const body=e.kind==="variable"?varBody:fixedBody,tr=document.createElement("tr");
  tr.innerHTML=`<td><input aria-label="بيان المصروف" data-id="${e.id}" data-f="name"></td>
  <td><input aria-label="مبلغ المصروف" type="number" min="0" data-id="${e.id}" data-f="amount" value="${Number(e.amount)||0}"></td>
  <td class="no-print"><button class="danger" data-del="${e.id}">حذف</button></td>`;
  tr.querySelector("[data-f=name]").value=e.name;body.appendChild(tr);
 });
 document.querySelectorAll("#fixedRows input,#variableRows input").forEach(inp=>inp.addEventListener("change",()=>run(async()=>{
  const e=S.expenses.find(x=>x.id==inp.dataset.id),f=inp.dataset.f;
  e[f]=f==="amount"?Math.max(0,Number(inp.value)||0):inp.value;
  ok(await sb.from("expenses").update(f==="amount"?{amount:e.amount,prev_amount:null}:{[f]:e[f]}).eq("id",e.id));renderTotals();say("تم الحفظ.");
 })));
 document.querySelectorAll("#fixedRows [data-del],#variableRows [data-del]").forEach(btn=>btn.addEventListener("click",()=>run(async()=>{
  ok(await sb.from("expenses").delete().eq("id",btn.dataset.del));
  S.expenses=S.expenses.filter(x=>x.id!=btn.dataset.del);renderExpenses();renderTotals();say("تم الحذف.");
 })));
}
async function expAction(fn,kind,msg){
 const all=$("expAllMonths").checked;
 if(!confirm(msg+(all?" في كل الأشهر؟":" لهذا الشهر؟")))return;
 const n=ok(await sb.rpc(fn,{p_kind:kind,p_month:all?null:monthKey}));
 await loadMonth();say(n?"تم ("+n+" بند).":"لا توجد بنود مطابقة.");
}
$("resetFixed").addEventListener("click",()=>run(()=>expAction("reset_expenses","fixed","تصفير المصاريف الثابتة (يمكن استرجاعها)")));
$("restoreFixed").addEventListener("click",()=>run(()=>expAction("restore_expenses","fixed","استرجاع المصاريف الثابتة")));
$("resetVar").addEventListener("click",()=>run(()=>expAction("reset_expenses","variable","تصفير المصاريف المتغيرة (يمكن استرجاعها)")));
$("restoreVar").addEventListener("click",()=>run(()=>expAction("restore_expenses","variable","استرجاع المصاريف المتغيرة")));
$("addExpense").addEventListener("click",()=>run(async()=>{
 const name=$("newExpenseName").value.trim(),amount=Math.max(0,Number($("newExpenseAmount").value)||0);
 if(!name){$("newExpenseName").focus();return}
 const row=ok(await sb.from("expenses").insert({month:monthKey,name,amount,kind:$("newExpenseKind").value}).select().single());
 S.expenses.push(row);$("newExpenseName").value="";$("newExpenseAmount").value="";
 renderExpenses();renderTotals();say("تمت الإضافة.");
}));

/* ---------- المجاميع ---------- */
let fundTimer=null;
function refreshFundSoon(){clearTimeout(fundTimer);fundTimer=setTimeout(()=>{if(!$("staffApp").hidden)run(()=>loadFund($("fundStaff")))},600)}
function renderTotals(){
 refreshFundSoon();
 const total=flats.length,paid=flats.filter(f=>S.paid.has(f.id)).length,income=paid*S.fee;
 const sum=k=>S.expenses.filter(e=>e.kind===k).reduce((s,e)=>s+(Number(e.amount)||0),0);
 const exp=sum("fixed")+sum("variable"),bal=income-exp;
 $("flatsSum").textContent=total;$("paidSum").textContent=paid;$("unpaidSum").textContent=total-paid;
 $("expected").textContent=money(total*S.fee);$("collected").textContent=money(income);$("unpaid").textContent=money((total-paid)*S.fee);
 $("fixedTotal").textContent=money(sum("fixed"));$("variableTotal").textContent=money(sum("variable"));
 $("expensesTotal").textContent=money(exp);$("expenseFooter").textContent=money(exp);
 $("balance").textContent=money(bal);const bc=$("balance").closest(".stat");bc.classList.toggle("neg",bal<0);bc.classList.toggle("green",bal>=0);
 const fv=(S.prevFund||0)+bal,fc=$("fund").closest(".stat");$("fund").textContent=money(fv);fc.classList.toggle("neg",fv<0);fc.classList.toggle("green",fv>=0);
}

/* ---------- طباعة وتصدير ---------- */
$("print").addEventListener("click",()=>{clearLetters();window.print()});
$("csv").addEventListener("click",()=>{
 const rows=[["العمارة","الشقة","المالك","الحالة","المبلغ"]];
 flats.forEach(f=>{const p=S.paid.has(f.id);rows.push([f.building,f.number,f.owner_name,p?"مؤدية":"غير مؤدية",p?S.fee:0])});
 const a=document.createElement("a"),url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.join(";")).join("\n")],{type:"text/csv;charset=utf-8"}));
 a.href=url;a.download="shams-chlalat-"+monthKey+".csv";a.click();URL.revokeObjectURL(url);
});

/* حفظ اختيار النسخة (هاتف/حاسوب) */
document.addEventListener("click",e=>{const a=e.target.closest("[data-ver]");if(a)try{localStorage.setItem("ver",a.dataset.ver)}catch(_){}});
