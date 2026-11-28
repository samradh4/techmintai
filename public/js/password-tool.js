// No network calls, storage, telemetry or non-cryptographic random fallback.
const sets = Object.freeze({lower:'abcdefghijklmnopqrstuvwxyz',upper:'ABCDEFGHIJKLMNOPQRSTUVWXYZ',digits:'0123456789',symbols:'!@#$%^&*()-_=+[]{}:;,.?'});
const ambiguous = new Set('0O1lI');
export function generatePassword(length, selected, excludeAmbiguous=false, rng=globalThis.crypto) {
  if(!Number.isInteger(length)||length<12||length>128) throw new Error('Choose a whole-number length from 12 to 128.');
  if(!Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length||selected.some(k=>!Object.hasOwn(sets,k))) throw new Error('Choose at least one valid character group.');
  if(!rng||typeof rng.getRandomValues!=='function') throw new Error('Secure randomness is unavailable. Use a modern browser over HTTPS.');
  const groups=selected.map(key=>[...sets[key]].filter(c=>!excludeAmbiguous||!ambiguous.has(c)).join(''));
  const pool=groups.join('');
  const bytes=new Uint8Array(128);
  const limit=256-(256%pool.length);
  // Rejection sampling avoids modulo bias. Reject complete candidates lacking a chosen group.
  // This samples uniformly from the allowed strings; no Math.random fallback.
  for(let attempt=0;attempt<2048;attempt++){
    let candidate='';
    for(let batch=0;batch<32&&candidate.length<length;batch++){
      rng.getRandomValues(bytes);
      for(const byte of bytes){if(byte<limit){candidate+=pool[byte%pool.length];if(candidate.length===length)break;}}
    }
    bytes.fill(0);
    if(candidate.length===length&&groups.every(group=>[...candidate].some(c=>group.includes(c))))return candidate;
  }
  throw new Error('Could not generate a password securely. Try again or use a trusted password manager.');
}
export function assessSample(value){
  if(typeof value!=='string'||value.length===0)return {level:0,label:'No sample entered',advice:'Enter a made-up example, not a password you actually use.'};
  const len=[...value].length;
  if(len>128)return {level:0,label:'Sample too long',advice:'Use a sample of up to 128 characters.'};
  const lower=value.toLowerCase();
  const common=/(password|qwerty|letmein|welcome|admin|iloveyou|123456|abc123|football|monkey|changeme)/i.test(value);
  const repeat=/^(.{1,8})\1+$/u.test(value)||/(.)\1{3,}/u.test(value);
  const sequence=['0123456789','abcdefghijklmnopqrstuvwxyz','qwertyuiop','asdfghjkl'].some(row=>{const rev=[...row].reverse().join('');return Array.from({length:Math.max(0,lower.length-4)},(_,i)=>lower.slice(i,i+5)).some(part=>row.includes(part)||rev.includes(part));});
  if(len<12||common||repeat||sequence)return {level:1,label:'Weak indicators detected',advice:'Use a longer, unique random password. Avoid familiar words, predictable sequences and repetition.'};
  if(len<20)return {level:2,label:'Consider more length',advice:'For generated passwords, prefer 20 or more random characters when the service allows it. This check cannot establish how unpredictable the sample is.'};
  return {level:3,label:'No obvious weak pattern found',advice:'Length is helpful, but this limited check cannot detect all common passwords, reuse, breach exposure or predictability. It does not certify security.'};
}
if(typeof document!=='undefined'){
  const byId=id=>document.getElementById(id);
  const root=byId('password-tool');
  if(root){
    const length=byId('pw-length'), generated=byId('pw-generated'), sample=byId('pw-sample'), status=byId('pw-status'), result=byId('pw-assessment'), meter=byId('pw-meter');
    const copy=byId('pw-copy'), reveal=byId('pw-reveal'), sampleReveal=byId('pw-sample-reveal');
    const controls=[...root.querySelectorAll('[data-pw-group]')];
    const clearGenerated=()=>{generated.value='';generated.type='password';reveal.textContent='Show';reveal.setAttribute('aria-pressed','false');copy.disabled=true;reveal.disabled=true;};
    const generate=()=>{
      clearGenerated();
      try{
        if(!globalThis.isSecureContext)throw new Error('Use HTTPS to generate passwords securely.');
        if(!length.checkValidity())throw new Error('Choose a whole-number length from 12 to 128.');
        generated.value=generatePassword(Number(length.value),controls.filter(x=>x.checked).map(x=>x.dataset.pwGroup),byId('pw-ambiguous').checked);
        copy.disabled=false;reveal.disabled=false;status.textContent='Generated '+generated.value.length+' random characters. Save in a trusted password manager.';
      }catch(e){status.textContent=e.message;}
    };
    const assess=()=>{const a=assessSample(sample.value);meter.value=a.level;result.textContent=a.label+'. '+a.advice;};
    const toggle=(field,button)=>{const visible=field.type==='password';field.type=visible?'text':'password';button.textContent=visible?'Hide':'Show';button.setAttribute('aria-pressed',String(visible));};
    byId('pw-generate').addEventListener('click',generate);
    reveal.addEventListener('click',()=>toggle(generated,reveal));
    sampleReveal.addEventListener('click',()=>toggle(sample,sampleReveal));
    copy.addEventListener('click',async()=>{
      if(!generated.value)return;
      try{await navigator.clipboard.writeText(generated.value);status.textContent='Copied. Clipboard history may retain it; save securely and clear the clipboard when finished.';}
      catch{status.textContent='Clipboard access is unavailable. Reveal and copy manually if needed.';}
    });
    sample.addEventListener('input',assess);
    const clearSample=()=>{sample.value='';sample.type='password';sampleReveal.textContent='Show';sampleReveal.setAttribute('aria-pressed','false');assess();};
    byId('pw-clear').addEventListener('click',()=>{clearGenerated();clearSample();status.textContent='Cleared from this page. Clipboard contents are not changed.';});
    byId('pw-check-generated').addEventListener('click',()=>{if(generated.value){sample.value=generated.value;sample.type='password';sampleReveal.textContent='Show';sampleReveal.setAttribute('aria-pressed','false');assess();}});
    window.addEventListener('pagehide',()=>{clearGenerated();clearSample();status.textContent='';});
    window.addEventListener('pageshow',e=>{if(e.persisted){clearGenerated();clearSample();status.textContent='';}});
    clearGenerated();clearSample();
  }
}
