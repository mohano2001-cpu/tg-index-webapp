import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js';
import { getAuth, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged,
  setPersistence, browserSessionPersistence } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';

const projectId = 'tg-index-webapp-mohano-260914';
const firebase = initializeApp({
  apiKey: 'AIzaSyDr6uPSMPaoYKbu_YJmlrKzxsFiC1F6xt0',
  authDomain: projectId + '.firebaseapp.com',
  projectId, appId: '1:756988342689:web:a52b7e3c79a703c3325be0',
}, 'tg-private-lithium');
const auth = getAuth(firebase);
const el = id => document.getElementById(id);
const status = text => { el('state').textContent = text; };
const metricLabels = {price:'현물가',ma20:'20일 이동평균',ma60:'60일 이동평균',yoy:'전년 대비'};
const fmt = new Intl.NumberFormat('ko-KR', {minimumFractionDigits:2, maximumFractionDigits:2});
const url = 'https://firestore.googleapis.com/v1/projects/' + projectId +
  '/databases/(default)/documents/privateSnapshots/lithium-delivered-cn-9005222';
let version = 0, data = null, charts = [];
function clearData(){
  charts.forEach(c=>c.destroy()); charts=[];
  data=null; el('view').hidden=true; el('reported').textContent=''; el('stats').replaceChildren();
}
function decode(v){
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return v.stringValue;
  if ('nullValue' in v) return null;
  throw new Error('지원하지 않는 스냅샷 형식');
}
function decodeFields(fs){return Object.fromEntries(Object.entries(fs).map(([k,v])=>[k,decode(v)]));}
function getRows(){
  const amount = Number(el('range').value);
  if(!amount) return data.data;
  const lower = new Date(data.latest.price.date + 'T00:00:00Z');
  lower.setUTCFullYear(lower.getUTCFullYear()-amount);
  return data.data.filter(r=>r.date>=lower.toISOString().slice(0,10));
}
function draw(){
  charts.forEach(c=>c.destroy()); charts=[];
  const rows=getRows();
  const fg=matchMedia('(prefers-color-scheme: dark)').matches?'#dedede':'#414653';
  const colors={price:'#2688ee',ma20:'#e47823',ma60:'#10a884',yoy:'#a768e5'};
  function chart(target,keys,unit){
    return new window.Chart(el(target), {
      type:'line',data:{labels:rows.map(r=>r.date),
        datasets:keys.map(k=>({label:metricLabels[k],data:rows.map(r=>r[k]),borderColor:colors[k],borderWidth:1.6,pointRadius:0,spanGaps:false}))},
      options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:'index',intersect:false},
        scales:{x:{ticks:{color:fg,maxTicksLimit:9}},y:{ticks:{color:fg,callback:v=>Number(v).toLocaleString('ko-KR')+(unit==='%'?'%':'')}}},
        plugins:{legend:{labels:{color:fg}},tooltip:{callbacks:{label:c=>c.parsed.y==null?'':c.dataset.label+': '+fmt.format(c.parsed.y)+' '+unit}}}}
    });
  }
  charts=[chart('price',['price','ma20','ma60'],'USD/톤'),chart('yoy',['yoy'],'%')];
}
function show(payload){
  const last=payload.data?.at(-1);
  if(payload.meta?.seriesId!=='commodity-lithium-delivered-cn-9005222'||payload.meta?.unit!=='USD/metric ton'||
      !last||!Number.isFinite(last.price)||last.price!==payload.latest?.price?.value||
      last.date!==payload.latest?.price?.date) throw new Error('스냅샷의 가격 기준 또는 최신값이 일치하지 않습니다.');
  data=payload;
  el('reported').textContent=last.date+' 기준 · '+payload.data.length.toLocaleString('ko-KR')+'개 관측치';
  for(const [key,label] of Object.entries(metricLabels)){
    const block=document.createElement('div'), dt=document.createElement('dt'), dd=document.createElement('dd');
    dt.textContent=label;
    dd.textContent=Number.isFinite(last[key])?fmt.format(last[key])+(key==='yoy'?'%':' USD/톤'):'—';
    block.append(dt,dd); el('stats').append(block);
  }
  el('view').hidden=false; draw();
}
el('range').addEventListener('change',()=>{if(data)draw();});
el('login').onclick=async()=>{
  try{await signInWithPopup(auth,new GoogleAuthProvider());}
  catch(e){status(e.code==='auth/popup-blocked'?'팝업을 허용한 뒤 다시 로그인해 주세요.':'Google 로그인을 완료하지 못했습니다. 다시 시도해 주세요.');}
};
el('logout').onclick=async()=>{try{await signOut(auth);}catch{status('로그아웃을 완료하지 못했습니다.');}};
try{await setPersistence(auth,browserSessionPersistence);}catch{}
onAuthStateChanged(auth,async user=>{
  const current=++version; clearData();
  el('login').disabled=false; el('login').hidden=!!user; el('logout').hidden=!user;
  if(!user){status('TG INDEX 소유자 Google 계정으로 로그인하면 차트를 볼 수 있습니다.');return;}
  status('비공개 스냅샷을 불러오는 중입니다.');
  try{
    const token=await user.getIdToken();
    const result=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',referrerPolicy:'no-referrer'});
    if(current!==version)return;
    if(result.status===401||result.status===403){status('이 Google 계정에는 이 스냅샷의 읽기 권한이 없습니다.');return;}
    if(result.status===404){status('첫 스냅샷 발행을 기다리는 중입니다.');return;}
    if(!result.ok)throw new Error('스냅샷 서버 응답 오류');
    const parsed=await result.json();
    if(current!==version)return;
    show(decodeFields(parsed.fields||{}));status('소유자 전용 스냅샷');
  }catch(e){if(current===version){clearData();status('스냅샷을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.');}}
});
