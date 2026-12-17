import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged,
  setPersistence, browserSessionPersistence } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';

const button=document.getElementById('tgLithiumUnlock');
const note=document.getElementById('tgLithiumAccessState');
const projectId='tg-index-webapp-mohano-260914';
const app=initializeApp({
  apiKey:'AIzaSyDr6uPSMPaoYKbu_YJmlrKzxsFiC1F6xt0',
  authDomain:projectId+'.firebaseapp.com',
  projectId,appId:'1:756988342689:web:a52b7e3c79a703c3325be0',
},'tg-private-lithium');
const auth=getAuth(app);
const url='https://firestore.googleapis.com/v1/projects/'+projectId+
  '/databases/(default)/documents/privateSnapshots/lithium-delivered-cn-9005222';
function raise(text){note.textContent=text;}
function report(payload){window.dispatchEvent(new CustomEvent('tg-lithium-verified-snapshot',{detail:payload}));}
function decode(v){
  if('mapValue' in v)return decodeFields(v.mapValue.fields||{});
  if('arrayValue' in v)return (v.arrayValue.values||[]).map(decode);
  if('integerValue' in v)return Number(v.integerValue);
  if('doubleValue' in v)return Number(v.doubleValue);
  if('stringValue' in v)return v.stringValue;
  if('nullValue' in v)return null;
  throw new Error('Unsupported snapshot value');
}
function decodeFields(fs){return Object.fromEntries(Object.entries(fs).map(([k,v])=>[k,decode(v)]));}
function validate(p){
  const rows=p.data, last=rows?.at(-1);
  return p.meta?.seriesId==='commodity-lithium-delivered-cn-9005222'&&p.meta?.unit==='USD/metric ton'&&
    p.meta?.yoyUnit==='percent'&&Array.isArray(rows)&&last&&last.price===p.latest?.price?.value&&
    last.date===p.latest?.price?.date&&rows.every((row,i)=>/^\d{4}-\d{2}-\d{2}$/.test(row.date)&&
      (!i||rows[i-1].date<row.date)&&Number.isFinite(row.price)&&row.price>0&&
      ['ma20','ma60','yoy'].every(key=>row[key]===null||Number.isFinite(row[key])));
}
let version=0;
let lastAttempt=0;
async function load(user){
  const current=++version;
  if(!user){
    report(null);button.hidden=false;button.disabled=false;raise('Google 로그인 후 최신 가격이 이 차트에 표시됩니다.');
    return;
  }
  lastAttempt=Date.now();
  button.disabled=true;
  try{
    const token=await user.getIdToken();
    const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',referrerPolicy:'no-referrer'});
    if(current!==version)return;
    if(!response.ok)throw new Error(response.status===401||response.status===403?'이 계정은 새 리튬 지표를 읽을 수 없습니다.':'새 리튬 지표를 불러오지 못했습니다.');
    const json=await response.json();
    if(current!==version)return;
    const payload=decodeFields(json.fields||{});
    if(!validate(payload))throw new Error('새 리튬 지표의 데이터 검증에 실패했습니다.');
    report(payload);raise('');button.hidden=true;
  }catch(e){
    if(current!==version)return;
    report(null);button.hidden=false;raise(e.message+' 기존 CIF China 차트를 표시합니다.');
  }finally{ if(current===version)button.disabled=false; }
}
button.addEventListener('click',async (e)=>{
  e.stopPropagation();
  button.disabled=true;
  try{await signInWithPopup(auth,new GoogleAuthProvider());}
  catch(e){raise(e.code==='auth/popup-blocked'?'팝업을 허용한 뒤 다시 시도하세요.':'Google 로그인에 실패했습니다. 다시 시도하세요.');}
  finally{button.disabled=false;}
});
try{await setPersistence(auth,browserSessionPersistence);}catch{}
onAuthStateChanged(auth,load);
window.addEventListener('focus',()=>{if(auth.currentUser&&Date.now()-lastAttempt>300000)load(auth.currentUser);});
