/* BOND Desks — live pool data, coupon schedule + quote. All figures computed, never hardcoded. */
const POOL_WALLET = "94sBKofyYj2LoytYMF2Ld7nw82G5kuZrRB3vzf7LDRnK";
const OTC_MINT = "MukLDtJ8Cx9DxLbeyLRSWPSposTMWuwHANbuaudpump";
const RPCS = ["https://solana-rpc.publicnode.com","https://solana.drpc.org","https://rpc.ankr.com/solana","https://api.mainnet-beta.solana.com"];
const POOL_TOTAL = 50_000_000;          // program size
const WEEKS = 52;
const WEEKLY = POOL_TOTAL / WEEKS;      // 961,538.46
let otcPrice = null, poolBal = null;

const $ = (id) => document.getElementById(id);
const fmt = (n, d=0) => n==null ? "—" : n.toLocaleString("en-US",{maximumFractionDigits:d});
const parseNum = (s) => { const v = parseFloat(String(s).replace(/[^0-9.]/g,"")); return isFinite(v)&&v>0 ? v : 0; };

async function rpcCall(method, params){
  for(const url of RPCS){
    try{
      const r = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})});
      const j = await r.json(); if(j.result!==undefined) return j.result;
    }catch(e){}
  }
  return null;
}
async function loadPool(){
  try{
    // POOL_WALLET is itself the $OTC token account, so a plain getAccountInfo
    // works — public RPCs 403 browser getTokenAccountsByOwner (indexed) now.
    const res = await rpcCall("getAccountInfo",[POOL_WALLET,{encoding:"jsonParsed"}]);
    const info = res && res.value && res.value.data && res.value.data.parsed && res.value.data.parsed.info;
    if(!info || info.mint !== OTC_MINT){ $("stPool").innerHTML = '<a href="https://solscan.io/account/'+POOL_WALLET+'" target="_blank" rel="noopener" style="color:inherit;text-decoration:none;border-bottom:1px dotted currentColor">verify ↗</a>'; return renderUsd(), buildRail(); }
    const bal = info.tokenAmount.uiAmount || 0;
    poolBal = bal;
    $("stPool").textContent = fmt(bal);
  }catch(e){ $("stPool").textContent = "on-chain"; }
  renderUsd(); buildRail();
}
async function loadPrice(){
  otcPrice = null;
  try{
    const r = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${OTC_MINT}`);
    const j = await r.json();
    const ps = (j?.pairs||[]).filter(p=>p.priceUsd).sort((a,b)=>(b.liquidity?.usd||0)-(a.liquidity?.usd||0));
    otcPrice = parseFloat(ps[0]?.priceUsd) || null;
  }catch(e){}
  if(otcPrice==null){
    try{
      const r = await fetch(`https://lite-api.jup.ag/price/v3?ids=${OTC_MINT}`);
      const j = await r.json();
      otcPrice = parseFloat(j?.[OTC_MINT]?.usdPrice ?? j?.data?.[OTC_MINT]?.price) || null;
    }catch(e){}
  }
  renderUsd(); calc(); buildRail();
}
function renderUsd(){
  if(poolBal!=null && otcPrice!=null) $("stPoolUsd").textContent = "$"+fmt(poolBal*otcPrice);
  else if(poolBal!=null) $("stPoolUsd").textContent = "—";
  renderLive();
}
/* live state: term-sheet dot + read time, and how many coupons the live balance covers */
function renderLive(){
  if(poolBal==null) return;
  $("liveDot").classList.add("on");
  const t = new Date().toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
  $("tsRead").textContent = "Pool read from chain at "+t+(otcPrice!=null?" · $OTC $"+otcPrice.toPrecision(3):"");
  const covers = Math.min(WEEKS, Math.floor(poolBal/WEEKLY));
  $("schedCover").textContent = covers+" of "+WEEKS;
  const plot = $("schedPlot"), line = plot.querySelector(".sched-live");
  if(line){ line.style.bottom = Math.min(100, poolBal/POOL_TOTAL*100)+"%"; line.hidden = false; line.querySelector("span").textContent = "live pool "+fmt(poolBal); }
}
function calc(){
  const yours = parseNum($("cYours").value);
  const total = Math.max(parseNum($("cTotal").value), yours);
  const weeks = parseInt($("cDur").value,10)||52;
  const matEl = document.querySelector(".bd-mat-b.on");
  const w = matEl ? parseFloat(matEl.dataset.w) : 1;
  if(!yours || !total){ ["oWeight","oShare","oWeek","oTotal","oUsd"].forEach(i=>$(i).textContent="—"); return; }
  const myWeighted = yours*w;
  const share = myWeighted/total;                 // total = total WEIGHTED stake in pool
  const wk = WEEKLY*share;
  const tot = wk*weeks;
  $("oWeight").textContent = fmt(myWeighted)+" ("+w.toFixed(2)+"×)";
  $("oShare").textContent = (share*100).toLocaleString("en-US",{maximumFractionDigits:4})+"%";
  $("oWeek").textContent = fmt(wk,0);
  $("oTotal").textContent = fmt(tot,0);
  $("oUsd").textContent = otcPrice!=null ? "$"+fmt(tot*otcPrice) : "—";
  $("oNote").textContent = "over "+weeks+" week"+(weeks==1?"":"s")+" at a "+w.toFixed(2)+"× maturity, assuming your share holds steady";
  drawAccrual(WEEKLY*yours/total, w, weeks);
  syncTenors();
}
/* cumulative $OTC by week: your maturity vs staying on call, same competing stake */
function drawAccrual(basePerWk, w, weeks){
  const svg = $("accrSvg"), W = 320, H = 110, max = basePerWk*w*WEEKS || 1;
  const X = (n)=> n/WEEKS*W, Y = (v)=> H - v/max*(H-6);
  const line = (m)=> "M0 "+H+" L"+W+" "+Y(basePerWk*m*WEEKS).toFixed(1);
  const xm = X(weeks).toFixed(1), ym = Y(basePerWk*w*weeks).toFixed(1);
  svg.innerHTML =
    '<path d="M0 '+H+'H'+W+'" stroke="currentColor" stroke-opacity=".25" stroke-width="1" fill="none" vector-effect="non-scaling-stroke"/>'+
    '<path d="'+line(1)+'" stroke="currentColor" stroke-opacity=".55" stroke-width="1.5" stroke-dasharray="4 4" fill="none" vector-effect="non-scaling-stroke"/>'+
    '<path d="M0 '+H+' L'+xm+' '+ym+' V'+H+'Z" fill="var(--otc)" fill-opacity=".14"/>'+
    '<path d="'+line(w)+'" stroke="var(--otc)" stroke-width="2.5" fill="none" vector-effect="non-scaling-stroke"/>'+
    '<path d="M'+xm+' 0V'+H+'" stroke="currentColor" stroke-opacity=".5" stroke-width="1" fill="none" vector-effect="non-scaling-stroke"/>';
  const boost = basePerWk*(w-1)*weeks;
  $("accrX").innerHTML = w>1 ? "Maturity boost over call: <b>+"+fmt(boost)+" $OTC</b> across "+weeks+" wk" : "On call: base coupon, fully liquid.";
}
function syncTenors(){
  const btns = [...document.querySelectorAll(".bd-mat-b")], i = btns.findIndex(b=>b.classList.contains("on"));
  document.querySelectorAll(".tenor").forEach(t=>t.classList.toggle("on", +t.dataset.pick===i));
}
/* the schedule: 52 bars, pool before each coupon */
function buildSchedule(){
  const plot = $("schedPlot"); let h = "";
  for(let k=0;k<WEEKS;k++) h += '<span class="b" style="--h:'+((POOL_TOTAL-k*WEEKLY)/POOL_TOTAL*100).toFixed(2)+'%;--i:'+k+'" data-k="'+k+'"></span>';
  plot.innerHTML = h + '<div class="sched-live" hidden><span></span></div>';
  const bars = plot.querySelectorAll(".b");
  const show = (k)=>{
    bars.forEach((b,j)=>{ b.classList.toggle("on", j===k); b.classList.toggle("past", j<k); });
    $("schedWk").textContent = "Coupon "+(k+1)+" of "+WEEKS;
    $("schedVal").textContent = "pool before: "+fmt(POOL_TOTAL-k*WEEKLY)+" $OTC · after: "+fmt(Math.max(0,POOL_TOTAL-(k+1)*WEEKLY))+" $OTC";
  };
  const pick = (e)=>{ const r = plot.getBoundingClientRect(), x = (e.touches?e.touches[0].clientX:e.clientX)-r.left; show(Math.max(0,Math.min(WEEKS-1,Math.floor(x/r.width*WEEKS)))); };
  plot.addEventListener("mousemove", pick); plot.addEventListener("touchstart", pick, {passive:true}); plot.addEventListener("touchmove", pick, {passive:true});
  plot.addEventListener("mouseleave", ()=>{ bars.forEach(b=>b.classList.remove("on","past")); $("schedWk").textContent = "Coupon 1 of "+WEEKS; $("schedVal").textContent = "pool before: "+fmt(POOL_TOTAL)+" $OTC"; });
  if("IntersectionObserver" in window){ const io = new IntersectionObserver((es)=>{ if(es[0].isIntersecting){ plot.classList.add("anim"); io.disconnect(); } },{threshold:.3}); io.observe(plot); }
}function buildRail(){
  const items = [
    ["POOL", poolBal!=null?fmt(poolBal)+" $OTC":"50,000,000 $OTC"],
    ["COUPON", fmt(WEEKLY,0)+" $OTC / week"],
    ["SCHEDULE", "52 weekly snapshots"],
    ["LOCKUPS", "none — tokens stay in your wallet"],
    ["POOL VALUE", (poolBal!=null&&otcPrice!=null)?"$"+fmt(poolBal*otcPrice):"verify on-chain"],
    ["VERIFY", "solscan → 94sB…DRnK"],
  ];
  const t = $("railTrack");
  const html = items.map(([k,v])=>`<span class="bd-tick"><b>${k}</b><span>${v}</span><span class="up">▮</span></span>`).join('<span class="bd-tick">·</span>');
  t.innerHTML = html + '<span class="bd-tick">·</span>' + html;
}
/* slider = log10 of total staked */
function sliderToTotal(v){ return Math.round(Math.pow(10, parseFloat(v))); }
$("cSlider").addEventListener("input", (e)=>{ $("cTotal").value = fmt(sliderToTotal(e.target.value)); calc(); });
document.querySelectorAll(".bd-mat-b").forEach(btn=>btn.addEventListener("click", ()=>{
  document.querySelectorAll(".bd-mat-b").forEach(b=>b.classList.remove("on"));
  btn.classList.add("on");
  const wk = parseInt(btn.dataset.wk,10);
  if(wk>0){ $("cDur").value = wk; $("durVal").textContent = wk; }
  calc();
}));
$("cDur").addEventListener("input",(e)=>{ $("durVal").textContent = e.target.value; calc(); });
["cYours","cTotal"].forEach(id=>$(id).addEventListener("input", ()=>{ 
  if(id==="cTotal"){ const t=parseNum($("cTotal").value); if(t>0) $("cSlider").value = Math.log10(t).toFixed(2); }
  calc();
}));
document.querySelectorAll(".tenor").forEach(t=>t.addEventListener("click", ()=>{
  document.querySelectorAll(".bd-mat-b")[+t.dataset.pick].click();
}));
document.querySelectorAll(".copy").forEach(b=>b.addEventListener("click", async ()=>{
  try{ await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied"; b.classList.add("ok"); setTimeout(()=>{ b.textContent = "Copy"; b.classList.remove("ok"); }, 1400); }catch(e){}
}));
function setThemeColor(){ const m = document.querySelector('meta[name="theme-color"]'); if(m) m.content = document.documentElement.getAttribute("data-theme")==="light" ? "#efeadf" : "#0e0e0d"; }
$("themeBtn").addEventListener("click", ()=>{
  const cur = document.documentElement.getAttribute("data-theme")==="dark"?"light":"dark";
  document.documentElement.setAttribute("data-theme",cur);
  try{ localStorage.setItem("bond-theme",cur); }catch(e){}
  setThemeColor();
});
/* reveal sections as they enter */
if("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches){
  const els = document.querySelectorAll(".sec-hd, .sched, .tenors, .ticket, .steps, .vrf, .faq");
  const io = new IntersectionObserver((es)=>es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); } }),{rootMargin:"0px 0px -8% 0px"});
  els.forEach(el=>{ if(el.getBoundingClientRect().top < innerHeight) return; el.classList.add("rv"); io.observe(el); });
  setTimeout(()=>els.forEach(el=>el.classList.add("in")), 4000);   // never leave content hidden
}
/* footer wordmark: fit exactly to the column width */
function fitWord(){ const el = document.querySelector(".ft-word"); if(!el) return; el.style.fontSize = ""; const ps = getComputedStyle(el.parentElement), w = el.parentElement.clientWidth - parseFloat(ps.paddingLeft) - parseFloat(ps.paddingRight), s = el.scrollWidth; if(s>0) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize)*w/s*0.995)+"px"; }
addEventListener("resize", fitWord); if(document.fonts) document.fonts.ready.then(fitWord);
setThemeColor(); fitWord(); buildSchedule(); buildRail(); calc(); loadPool(); loadPrice();
