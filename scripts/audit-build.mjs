import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

const directory = 'dist';
if (!fs.existsSync(directory)) {
  console.error('Build dist/ before running the audit.');
  process.exit(1);
}
const paths = [];
const walk = (folder) => {
  for (const entry of fs.readdirSync(folder, {withFileTypes:true})) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) walk(file);
    else paths.push(file);
  }
};
walk(directory);
const pages = paths.filter(file => file.endsWith('.html'));
const errors = [];
const seenCanonical = new Set();
let maxPage = {file:'', bytes:0};
for (const file of pages) {
  const html = fs.readFileSync(file, 'utf8');
  const bytes = Buffer.byteLength(html, 'utf8');
  if (bytes > maxPage.bytes) maxPage = {file,bytes};
  if (bytes > 130_000) errors.push(`${file}: HTML is ${Math.round(bytes/1024)} KB (130 KB limit)`);
  if (!/<html[^>]*lang="en"/.test(html)) errors.push(`${file}: missing lang=en`);
  const countH1 = (html.match(/<h1(?:\s|>)/g)||[]).length;
  if (countH1 !== 1) errors.push(`${file}: expected 1 h1, found ${countH1}`);
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${file}: missing title`);
  if (!/<meta name="description" content="[^"]+"/.test(html)) errors.push(`${file}: missing description`);
  if (!/property="og:image"/.test(html)) errors.push(`${file}: missing social image`);
  if (!/application\/ld\+json/.test(html)) errors.push(`${file}: missing structured data`);
  if (!/name="robots" content="noindex/.test(html)) {
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/);
    if (!canonical) errors.push(`${file}: missing canonical`);
    else if (seenCanonical.has(canonical[1])) errors.push(`${file}: duplicate canonical ${canonical[1]}`);
    else if (!canonical[1].startsWith('https://techmintai.com/')) errors.push(`${file}: incorrect canonical host`);
    else seenCanonical.add(canonical[1]);
  }
}
const assets = paths.filter(file => /\.(css|js)$/.test(file));
const largestCss = assets.filter(file=>file.endsWith('.css')).sort((a,b)=>fs.statSync(b).size-fs.statSync(a).size)[0];
const largestJs = assets.filter(file=>file.endsWith('.js')).sort((a,b)=>fs.statSync(b).size-fs.statSync(a).size)[0];
if (largestCss && fs.statSync(largestCss).size > 90_000) errors.push(`${largestCss}: CSS exceeds 90 KB budget`);
if (largestJs && fs.statSync(largestJs).size > 75_000) errors.push(`${largestJs}: JS exceeds 75 KB budget`);
for (const required of ['robots.txt','sitemap-index.xml','rss.xml','guides/index.html','tools/index.html','articles/compound-interest-explained/index.html']) {
  if (!fs.existsSync(path.join(directory,required))) errors.push(`${required}: missing required output`);
}
if (pages.length < 22) errors.push(`Only ${pages.length} pages built; expected at least 22`);

// Exercise the published calculator script with a minimal DOM harness.
// This verifies arithmetic, formatting, invalid input handling and one legacy calculator.
const calculatorScript = fs.readFileSync(path.join(directory,'js/calculators.js'),'utf8');
function simulateCalculator(type, values, invalid=false) {
  const element=()=>({children:[],textContent:'',hidden:true,append(...nodes){this.children.push(...nodes);},replaceChildren(...nodes){this.children=nodes;}});
  const output=element(), error=element();
  const fields=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value:String(value),checkValidity:()=>!invalid}]));
  const form={dataset:{calculator:type},elements:{namedItem:key=>fields[key]},querySelectorAll:()=>Object.entries(fields).filter(([key])=>key!=='currency').map(([,field])=>field),addEventListener(){}};
  const document={querySelector:()=>form,getElementById:id=>id==='calc-output'?output:error,createElement:element};
  vm.runInNewContext(calculatorScript,{document,Intl});
  return {error:!error.hidden,values:Object.fromEntries((output.children[0]?.children??[]).map(node=>[node.children[1].textContent,node.children[0].textContent]))};
}
const roiDefaults={currency:'USD',hours:100,hourlyCost:25,automated:60,realized:80,recurring:150,setup:600};
const roiDefault=simulateCalculator('ai-automation-roi',roiDefaults);
for(const [label,expected] of Object.entries({'Net monthly benefit':'$1,050.00','First-year net benefit':'$12,000.00','First-year ROI':'500%','Simple payback':'0.57 months','Hours recovered per month':'60 hours','Monthly realized value':'$1,200.00','First-year total cost':'$2,400.00'})){
  if(roiDefault.error||roiDefault.values[label]!==expected)errors.push('ROI default mismatch: '+label+' '+roiDefault.values[label]);
}
for(const [changes,label,expected] of [
  [{realized:0},'First-year ROI','-100%'],
  [{realized:0},'Simple payback','Not reached'],
  [{recurring:0,setup:0},'First-year ROI','Undefined (zero cost)'],
  [{setup:0},'Simple payback','No upfront cost'],
  [{realized:10,recurring:150},'Simple payback','Not reached'],
  [{currency:'GBP'},'Net monthly benefit','£1,050.00'],
  [{hours:0},'Hours recovered per month','0 hours']
]){
  const x=simulateCalculator('ai-automation-roi',{...roiDefaults,...changes});
  if(x.error||x.values[label]!==expected)errors.push('ROI edge case mismatch: '+label+' '+x.values[label]);
}
const invalidRoi=simulateCalculator('ai-automation-roi',{...roiDefaults,automated:101},true);
if(!invalidRoi.error||Object.keys(invalidRoi.values).length)errors.push('ROI must reject invalid input');
const roiPage=fs.readFileSync(path.join(directory,'tools/ai-automation-roi/index.html'),'utf8');
if(!roiPage.includes('data-calculator="ai-automation-roi"')||!roiPage.includes('Time savings are not guaranteed cash savings'))errors.push('ROI page missing markup or caveat');
for(const file of ['index.html','tools/index.html','sitemap-0.xml','articles/ai-agent-cost-per-task/index.html','articles/how-to-calculate-ai-api-costs/index.html','articles/automate-small-business-workflows/index.html']){
  if(!fs.readFileSync(path.join(directory,file),'utf8').includes('/tools/ai-automation-roi/'))errors.push('ROI discovery missing: '+file);
}
const apiDefaults={currency:'USD',inputTokens:2000,outputTokens:500,inputPrice:1,outputPrice:4,requests:1000,days:30};
const defaultApi=simulateCalculator('ai-api-cost',apiDefaults);
for(const [label,expected] of Object.entries({'Estimated monthly cost':'$120.00','Cost per request':'$0.004','Daily cost':'$4.00','Monthly input cost':'$60.00','Monthly output cost':'$60.00'})){
  if(defaultApi.error||defaultApi.values[label]!==expected) errors.push('API calculator default: '+label+' expected '+expected+' got '+defaultApi.values[label]);
}
const freeApi=simulateCalculator('ai-api-cost',{...apiDefaults,inputPrice:0,outputPrice:0});
if(freeApi.error||freeApi.values['Estimated monthly cost']!=='$0.00') errors.push('API calculator must support zero prices');
const inactiveApi=simulateCalculator('ai-api-cost',{...apiDefaults,requests:0});
if(inactiveApi.error||inactiveApi.values['Estimated monthly cost']!=='$0.00'||inactiveApi.values['Cost per request']!=='$0.004') errors.push('API calculator must support zero requests');
const tinyApi=simulateCalculator('ai-api-cost',{...apiDefaults,inputTokens:1,outputTokens:0,inputPrice:0.0001});
if(tinyApi.error||tinyApi.values['Cost per request']!=='Less than $0.00000001') errors.push('API calculator must not display tiny positive costs as zero');
const gbpApi=simulateCalculator('ai-api-cost',{...apiDefaults,currency:'GBP'});
if(gbpApi.error||gbpApi.values['Estimated monthly cost']!=='£120.00') errors.push('API calculator currency display must not convert prices');
const invalidApi=simulateCalculator('ai-api-cost',{...apiDefaults,days:32},true);
if(!invalidApi.error||Object.keys(invalidApi.values).length) errors.push('API calculator must reject invalid input');
const largeApi=simulateCalculator('ai-api-cost',{...apiDefaults,inputTokens:1e9,outputTokens:1e9,inputPrice:1e6,outputPrice:1e6,requests:1e9});
if(!largeApi.error||Object.keys(largeApi.values).length) errors.push('API calculator must reject impractically large totals');
const legacy=simulateCalculator('compound-interest',{currency:'USD',principal:1000,monthly:100,rate:0,years:1});
if(legacy.error||legacy.values['Estimated balance']!=='$2,200') errors.push('Existing compound-interest calculation changed');
const apiPage=path.join(directory,'tools/ai-api-cost/index.html');
const apiArticle=path.join(directory,'articles/how-to-calculate-ai-api-costs/index.html');
if(!fs.existsSync(apiPage)||!fs.existsSync(apiArticle)) errors.push('AI API calculator or article missing from build');
else {
  const toolHtml=fs.readFileSync(apiPage,'utf8'), articleHtml=fs.readFileSync(apiArticle,'utf8');
  if(!toolHtml.includes('data-calculator="ai-api-cost"')||!toolHtml.includes('/articles/how-to-calculate-ai-api-costs/')) errors.push('AI API calculator markup or guide link missing');
  if(!articleHtml.includes('/tools/ai-api-cost/')||!articleHtml.includes('<title>How to Calculate AI API Costs | TechMintAI</title>')) errors.push('AI API guide link or SEO title missing');
  const sitemaps=paths.filter(file=>/sitemap[^/]*\.xml$/.test(file)).map(file=>fs.readFileSync(file,'utf8')).join('');
  for(const url of ['https://techmintai.com/tools/ai-api-cost/','https://techmintai.com/articles/how-to-calculate-ai-api-costs/']) if(!sitemaps.includes(url)) errors.push('Missing sitemap URL: '+url);
}


// Password tool: test actual published code, not a duplicate implementation.
const passwordPage=path.join(directory,'tools/password-generator/index.html');
const passwordArticle=path.join(directory,'articles/how-to-create-strong-passwords/index.html');
const passwordScript=path.join(directory,'js/password-tool.js');
if(![passwordPage,passwordArticle,passwordScript].every(file=>fs.existsSync(file))) errors.push('Password tool, script or guide missing');
else {
  const {generatePassword,assessSample}=await import('../dist/js/password-tool.js');
  const assert=(condition,label)=>{if(!condition)errors.push('Password tool: '+label);};
  const groups=['lower','upper','digits','symbols'];
  for(let i=0;i<24;i++){
    const generated=generatePassword(24,groups,true,webcrypto);
    assert(generated.length===24,'default length');
    assert(/[a-z]/.test(generated)&&/[A-Z]/.test(generated)&&/[0-9]/.test(generated)&&/[^a-zA-Z0-9]/.test(generated),'each chosen group present');
    assert(!/[0O1lI]/.test(generated),'ambiguous characters excluded');
  }
  assert(/^[a-z]{12}$/.test(generatePassword(12,['lower'],false,webcrypto)),'lowercase only / minimum length');
  assert(/^[0-9]{128}$/.test(generatePassword(128,['digits'],false,webcrypto)),'digits only / maximum length');
  for(const [length,selected,rng] of [[11,groups,webcrypto],[129,groups,webcrypto],[12.5,groups,webcrypto],[24,[],webcrypto],[24,['invalid'],webcrypto],[24,groups,null]]){
    let rejected=false;try{generatePassword(length,selected,false,rng);}catch{rejected=true;}
    assert(rejected,'reject invalid length, selection or missing crypto');
  }
  // First byte must be rejected when 256 does not divide the pool size.
  const deterministic={getRandomValues(buffer){buffer.fill(0);buffer[0]=255;buffer[1]=1;return buffer;}};
  assert(generatePassword(12,['lower'],false,deterministic)==='baaaaaaaaaaa','unbiased rejection of out-of-range byte');
  assert(assessSample('').level===0,'empty sample');
  for(const sample of ['short','Password1234567890!','aaaaaaaaaaaaaaaaaaaaaaaa','abcdefghijklmno','12345678901234567890']){
    assert(assessSample(sample).level===1,'obvious weak sample');
  }
  assert(assessSample('N7x!h4qZp6&cV2r9').level===2,'medium length warning');
  assert(assessSample('N7x!h4qZp6&cV2r9T8s?m5').label==='No obvious weak pattern found','avoid guaranteeing strength');
  const html=fs.readFileSync(passwordPage,'utf8').replace(/&#(?:39|x27);|&apos;/gi,"'");
  const guide=fs.readFileSync(passwordArticle,'utf8');
  assert(html.includes('connect-src \'none\'')&&html.includes('form-action \'none\'')&&html.includes('script-src \'self\''),'strict page CSP');
  assert(!/\bdata-(?:ga4|clarity)-id\b/.test(html),'tracking IDs absent from private page');
  assert(!/\/js\/consent\.js|googletagmanager\.com|clarity\.ms|adsbygoogle\.js/.test(html),'no analytics or advertising scripts');
  assert(!/<form(?:\s|>)/i.test(html),'no form submission');
  assert(html.includes('/js/password-tool.js')&&html.includes('/articles/how-to-create-strong-passwords/'),'script and guide link');
  assert(guide.includes('/tools/password-generator/')&&guide.includes('<title>How to Create Strong Passwords | TechMintAI</title>'),'guide link and title');
  const xml=paths.filter(file=>/sitemap[^/]*\.xml$/.test(file)).map(file=>fs.readFileSync(file,'utf8')).join('');
  for(const url of ['https://techmintai.com/tools/password-generator/','https://techmintai.com/articles/how-to-create-strong-passwords/']) assert(xml.includes(url),'sitemap includes '+url);
}


// Ensure recording service cannot reappear in any built page or script.
// Historical privacy-policy disclosures are intentionally permitted.
for(const file of pages){
  const html=fs.readFileSync(file,'utf8');
  if(/data-clarity-(?:id|mask)|zjwxtjygy6|(?:www\.)?clarity\.ms/i.test(html))errors.push(file+': recording integration found');
  if(!html.includes('<meta name="google-adsense-account" content="ca-pub-7796936600916162"'))errors.push(file+': AdSense ownership verification missing');
}
const consentSource=fs.readFileSync(path.join(directory,'js/consent.js'),'utf8');
if(/clarity\.ms|window\.clarity|clarityId|zjwxtjygy6/i.test(consentSource))errors.push('Recording loader still present');
function simulateConsent(saved={},cookies='_clck=old; _clsk=old; _ga=existing'){
  const loads=[],writes=[],calls=[],handlers={};
  const banner={hidden:true,querySelector:()=>({focus(){}}),querySelectorAll:()=>['accept','decline'].map(choice=>({dataset:{consent:choice},addEventListener(_event,fn){handlers[choice]=fn;}}))};
  const doc={documentElement:{dataset:{ga4Id:'G-TEST123'}},getElementById:id=>id==='analytics-consent'?banner:{addEventListener(_event,fn){handlers.settings=fn;}},createElement:()=>({}),head:{append(script){loads.push(script.src);}}};
  Object.defineProperty(doc,'cookie',{get:()=>cookies,set:v=>writes.push(v)});
  const win={location:{reload(){calls.push('reload');}}};
  const storage={getItem:key=>saved[key]??null,setItem:(key,value)=>{saved[key]=value;}};
  vm.runInNewContext(consentSource,{document:doc,window:win,localStorage:storage,Date,encodeURIComponent});
  return {loads,writes,calls,handlers,banner,win,saved};
}
const newVisitor=simulateConsent();
if(newVisitor.loads.length||newVisitor.banner.hidden)errors.push('GA consent must be opt-in');
newVisitor.handlers.accept();
if(newVisitor.loads.length!==1||!newVisitor.loads[0].includes('googletagmanager.com/gtag/js?id=G-TEST123'))errors.push('GA script must load once after consent');
if(!newVisitor.win.dataLayer?.some(args=>args[0]==='config'&&args[1]==='G-TEST123'&&args[2].allow_google_signals===false&&args[2].allow_ad_personalization_signals===false))errors.push('GA advertising signals must stay disabled');
newVisitor.handlers.accept();
if(newVisitor.loads.length!==1)errors.push('Duplicate GA loader');
newVisitor.handlers.decline();
if(!newVisitor.win['ga-disable-G-TEST123']||!newVisitor.calls.includes('reload')||!newVisitor.writes.some(x=>x.startsWith('_ga=;')))errors.push('GA withdrawal failed');
const prior=simulateConsent({'techmintai_analytics_consent_v2':'accept'});
if(prior.loads.length!==1||!prior.writes.some(x=>x.startsWith('_clck=;'))||!prior.writes.some(x=>x.startsWith('_clsk=;'))||prior.writes.some(x=>x.startsWith('_ga=;')))errors.push('Existing consent or legacy cookie cleanup failed');
for(const saved of [{'techmintai_analytics_consent_v2':'decline'},{'techmintai_analytics_consent_v1':'decline'}]){
  const declined=simulateConsent(saved);
  if(declined.loads.length||!declined.banner.hidden||!declined.writes.some(x=>x.startsWith('_ga=;')))errors.push('Prior refusal must stay respected');
}
for(const file of ['vercel.json','netlify.toml']){
  const source=fs.readFileSync(file,'utf8');
  if(/clarity\.ms|c\.bing\.com/i.test(source))errors.push(file+': obsolete recording origins permitted');
  if(!source.includes('www.googletagmanager.com')||!source.includes('google-analytics.com')||!source.includes('pagead2.googlesyndication.com'))errors.push(file+': required Google origins missing');
}


// Keep the existing payment guide URL, direct answer and substantive examples intact.
const paymentGuide=fs.readFileSync(path.join(directory,'articles/recognize-digital-payment-scams/index.html'),'utf8');
if(!paymentGuide.includes('<title>Verify a Digital Payment Request Before Sending Money</title>'))errors.push('Payment guide search title missing');
if(!paymentGuide.includes('Three realistic payment verification examples')||!paymentGuide.includes('Before sending money, contact the requester'))errors.push('Payment guide practical answer missing');
if(!paymentGuide.includes('href="https://techmintai.com/articles/recognize-digital-payment-scams/"'))errors.push('Payment guide canonical changed');
for(const slug of ['how-to-create-strong-passwords','password-managers-and-passkeys','ai-budgeting-apps-guide','automate-small-business-workflows']){
  if(!fs.readFileSync(path.join(directory,'articles',slug,'index.html'),'utf8').includes('href="/articles/recognize-digital-payment-scams/"'))errors.push('Missing payment guide link: '+slug);
}
// Verify the new free reader resource is shipped, local-only and limited to its article.
if(!paymentGuide.includes('id="payment-checklist"')||!paymentGuide.includes('/resources/payment-verification-checklist.txt')||!paymentGuide.includes('type="reset"'))errors.push('Payment verification checklist missing');
const checklistHtml=paymentGuide.match(/<section\b[^>]*id="payment-checklist"[\s\S]*?<\/section>/)?.[0]||'';
if((checklistHtml.match(/type="checkbox"/g)||[]).length!==5||/\b(?:action|name)=|<script\b|type="submit"/i.test(checklistHtml))errors.push('Checklist must be five local checkboxes without submission');
const checklistText=fs.readFileSync(path.join(directory,'resources/payment-verification-checklist.txt'),'utf8');
if((checklistText.match(/^\[ \]/gm)||[]).length!==5||!checklistText.includes('does not prove a payment is safe'))errors.push('Offline checklist incomplete');
const savingsGuide=fs.readFileSync(path.join(directory,'articles/how-to-calculate-ai-api-costs/index.html'),'utf8');
if(!savingsGuide.includes('net monthly savings are $45')||!savingsGuide.includes('simple payback is two months'))errors.push('AI cost savings example missing');
const ratesGuide=fs.readFileSync(path.join(directory,'articles/apr-vs-apy-explained/index.html'),'utf8');
if(!ratesGuide.includes('annual equivalent rate (AER)')||!ratesGuide.includes('5.116%'))errors.push('Rate comparison explanation missing');


// Voice scam guide: ensure publication, original intent, source links and navigation.
const voicePath='/articles/how-to-spot-ai-voice-scams/';
const voiceFile=path.join(directory,'articles/how-to-spot-ai-voice-scams/index.html');
if(!fs.existsSync(voiceFile))errors.push('Voice scam guide not built');
else{
  const voiceHtml=fs.readFileSync(voiceFile,'utf8');
  for(const value of ['<title>How to Spot AI Voice Scams Before Sending Money</title>','https://techmintai.com'+voicePath,'Three scenarios to recognize','hypothetical','Police Scotland','ReportFraud.ftc.gov','https://www.reportfraud.police.uk/reporting-a-fraud/','https://consumer.ftc.gov/articles/what-do-if-you-were-scammed','href="/articles/recognize-digital-payment-scams/"','href="/articles/password-managers-and-passkeys/"'])if(!voiceHtml.includes(value))errors.push('Voice scam guide missing: '+value);
}
for(const route of ['index.html','category/fintech/index.html','guides/index.html','articles/recognize-digital-payment-scams/index.html','articles/ai-agents-vs-chatbots/index.html','articles/password-managers-and-passkeys/index.html']){
  if(!fs.readFileSync(path.join(directory,route),'utf8').includes(voicePath))errors.push('Voice scam guide link missing: '+route);
}
for(const file of ['rss.xml','sitemap-0.xml']){
  if(!fs.readFileSync(path.join(directory,file),'utf8').includes('https://techmintai.com'+voicePath))errors.push('Voice scam guide discovery missing: '+file);
}


const stablecoinSlugs=['what-are-stablecoins-usdt-usdc','why-stablecoins-lose-their-peg','how-stablecoin-issuers-make-money'];
for (const slug of stablecoinSlugs) {
  const html=fs.readFileSync(path.join(directory,'articles',slug,'index.html'),'utf8');
  for (const related of stablecoinSlugs.filter(s=>s!==slug)) {
    if(!html.includes('href="/articles/'+related+'/"')) errors.push('Missing stablecoin cluster link: '+slug+' to '+related);
  }
}
for(const [slug,terms] of [
  ['why-stablecoins-lose-their-peg',['Why Do Stablecoins Lose Their Peg?','1,000 tokens at $0.97','return to the peg is not guaranteed']],
  ['how-stablecoin-issuers-make-money',['How Do Stablecoin Issuers Make Money?','$100 million reserve example','not necessarily accounting net profit']]
]){
  const route='/articles/'+slug+'/';
  const html=fs.readFileSync(path.join(directory,'articles',slug,'index.html'),'utf8');
  for(const term of terms)if(!html.includes(term))errors.push('Missing stablecoin guide content: '+term);
  for(const page of ['index.html','guides/index.html','category/fintech/index.html','sitemap-0.xml','rss.xml']){
    if(!fs.readFileSync(path.join(directory,page),'utf8').includes(route))errors.push('Missing stablecoin discovery: '+page+' '+slug);
  }
}

// Content recovery: run the downloadable synthetic lab and compare with its published output.
const {runLabs}=await import('../dist/resources/techmintai-workflow-lab.mjs');
const lab=runLabs();
const reference=JSON.parse(fs.readFileSync(path.join(directory,'resources/techmintai-workflow-lab-results.json'),'utf8'));
if(JSON.stringify(lab)!==JSON.stringify(reference))errors.push('Published lab output differs from runnable code');
if(lab.budgeting.netSpendCents!==10000||lab.budgeting.naiveOutflowCents!==36000||lab.budgeting.categoryCents.groceries!==6000)errors.push('Synthetic budgeting example changed');
if(lab.workflow.queued!==3||lab.workflow.duplicates!==1||lab.workflow.manualReview!==1||lab.workflow.noContactPermission!==1||lab.workflow.messagesSent!==0)errors.push('Synthetic routing result changed');
if(lab.agent.faqHandled!==1||lab.agent.assistantHandled!==3||lab.agent.assistantEscalated!==3||lab.agent.refundsIssued!==0)errors.push('Synthetic permission-boundary result changed');
if(lab.models.liveRequests!==0||lab.models.workloads.map(x=>x.monthlyUSD).join(',')!=='120,360,60')errors.push('Synthetic model cost estimates changed');
for(const w of lab.models.workloads){
  const result=simulateCalculator('ai-api-cost',{...apiDefaults,inputTokens:w.input,outputTokens:w.output,requests:w.calls});
  if(result.error||result.values['Estimated monthly cost']!== '$'+w.monthlyUSD.toFixed(2))errors.push('Calculator disagrees with lab: '+w.name);
}
for(const slug of ['ai-budgeting-apps-guide','ai-agents-vs-chatbots','automate-small-business-workflows','what-is-vibe-coding','how-to-calculate-ai-api-costs']){
  const html=fs.readFileSync(path.join(directory,'articles',slug,'index.html'),'utf8');
  if(!html.includes('/resources/techmintai-workflow-lab.mjs')||!html.includes('/resources/techmintai-workflow-lab-results.json'))errors.push('Missing reproducible resources: '+slug);
}
const budget=fs.readFileSync(path.join(directory,'resources/zero-based-budget-example.csv'),'utf8').trim().split('\n').slice(1).map(x=>x.split(','));
for(const col of [1,2])if(budget.reduce((sum,row)=>sum+Number(row[col]),0)!==3200)errors.push('Budget example allocations must reconcile');
if(!fs.readFileSync(path.join(directory,'articles/zero-based-budget-guide/index.html'),'utf8').includes('/resources/zero-based-budget-example.csv'))errors.push('Budget worksheet link missing');
const compoundExample=simulateCalculator('compound-interest',{currency:'USD',principal:1000,monthly:0,rate:5,years:2});
if(compoundExample.error||compoundExample.values['Estimated balance']!=='$1,105')errors.push('Monthly compounding example differs');
const feeExample=simulateCalculator('investment-fees',{currency:'USD',principal:10000,monthly:0,rate:7,feeA:0.1,feeB:1,years:20});
if(feeExample.error||feeExample.values['Fund A projected value']!=='$39,592'||feeExample.values['Fund B projected value']!=='$33,102'||feeExample.values['Difference: A minus B']!=='$6,490')errors.push('Fee illustration differs from calculator');
const equalFees=simulateCalculator('investment-fees',{currency:'USD',principal:10000,monthly:100,rate:-2,feeA:1,feeB:1,years:2});
if(equalFees.error||equalFees.values['Difference: A minus B']!=='$0')errors.push('Equal fees must have zero difference');
const savingsExample=simulateCalculator('savings-goal',{currency:'USD',target:4500,principal:900,rate:0,years:1});
if(savingsExample.error||savingsExample.values['Required monthly savings']!=='$300')errors.push('Savings example differs from calculator');
const investmentExample=simulateCalculator('monthly-investment',{currency:'USD',monthly:200,rate:0,years:1});
if(investmentExample.error||investmentExample.values['Estimated future value']!=='$2,400')errors.push('Monthly contribution zero-rate example differs');
const loanExample=simulateCalculator('loan-payment',{currency:'USD',principal:20000,rate:7,years:5});
if(loanExample.error||loanExample.values['Monthly payment']!=='$396.02')errors.push('Loan payment precision regression');
for(const file of pages.filter(f=>f.includes('/articles/')&&f.endsWith('/index.html'))){
  const html=fs.readFileSync(file,'utf8');
  if(!html.includes('External reference pages were not independently rechecked in this revision'))errors.push('Missing source-review limitation: '+file);
}


// Validate default numeric fields against the generated HTML step/min/max attributes.
// The arithmetic harness alone cannot detect invalid default input values.
for(const slug of ['compound-interest','monthly-investment','loan-payment','savings-goal','investment-fees','ai-api-cost','ai-automation-roi']){
  const html=fs.readFileSync(path.join(directory,'tools',slug,'index.html'),'utf8');
  const fields=[...html.matchAll(/<input\b[^>]*>/g)].map(m=>m[0]).filter(tag=>/\btype="number"/.test(tag));
  if(!fields.length)errors.push('No numeric inputs: '+slug);
  for(const tag of fields){
    const attr=name=>tag.match(new RegExp('\\b'+name+'="([^"]*)"'))?.[1];
    const name=attr('name'),value=Number(attr('value')),min=Number(attr('min')),max=Number(attr('max')),step=attr('step');
    if(!Number.isFinite(value)||!Number.isFinite(min)||!Number.isFinite(max)||value<min||value>max)errors.push('Invalid default range: '+slug+'/'+name);
    if(step!=='any'){
      const n=Number(step||1),steps=(value-min)/n;
      if(!Number.isFinite(steps)||n<=0||Math.abs(steps-Math.round(steps))>1e-7)errors.push('Default step mismatch: '+slug+'/'+name);
    }
    if(name==='years'&&(min!==0.5||step!=='0.5'))errors.push('Year selector must align to six-month increments: '+slug);
  }
}
// Test the isolated dormant runtime with simulated DOM objects; no network requests.
await import('./check-ad-runtime.mjs');
// The article ad unit is prepared but no advertising may be emitted before launch approval.
const adConfig=fs.readFileSync('src/ads.ts','utf8');
if(!adConfig.includes("slot: '5368220518'")||!adConfig.includes("client: 'ca-pub-7796936600916162'")||!adConfig.includes('ADS_RUNTIME_READY: boolean = false'))errors.push('Prepared article advertising configuration changed or lock removed');
for(const file of pages){
  const html=fs.readFileSync(file,'utf8');
  if(/adsbygoogle\.js|<ins\b[^>]*class=["'][^"']*adsbygoogle|data-ad-slot=/.test(html))errors.push('Advertising must remain inactive until verified launch: '+file);
}
// Verify the two new educational comparison guides and discovery paths.
for(const [slug,category,terms] of [
  ['ai-agent-cost-per-task','ai',['$0.25','$0.21','agent-cost-comparison']],
  ['stablecoin-payment-fees-explained','fintech',['$493','$489.50','payment-cost-comparison']]
]){
  const route='/articles/'+slug+'/';
  const html=fs.readFileSync(path.join(directory,'articles',slug,'index.html'),'utf8');
  for(const term of [...terms,'"@type":"Article"','2026-12-11'])if(!html.includes(term))errors.push('New guide missing '+term+': '+slug);
  for(const file of ['index.html','guides/index.html','category/'+category+'/index.html','rss.xml','sitemap-0.xml']){
    if(!fs.readFileSync(path.join(directory,file),'utf8').includes(route))errors.push('New guide discovery missing: '+file+' '+slug);
  }
}
const sellerRecord=fs.readFileSync(path.join(directory,'ads.txt'),'utf8').trim();
if(sellerRecord!=='google.com, pub-7796936600916162, DIRECT, f08c47fec0942fa0')errors.push('ads.txt does not match site ownership publisher');

if (errors.length) {
  console.error('Audit failed:\n'+errors.join('\n'));
  process.exit(1);
}
console.log(`Audit passed: ${pages.length} HTML pages; max page ${(maxPage.bytes/1024).toFixed(1)} KB (${maxPage.file})`);
if(largestCss)console.log(`Largest stylesheet: ${(fs.statSync(largestCss).size/1024).toFixed(1)} KB`);
if(largestJs)console.log(`Largest JavaScript file: ${(fs.statSync(largestJs).size/1024).toFixed(1)} KB`);
