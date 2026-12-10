import assert from 'node:assert/strict';
import { initializeArticleDisplay } from '../src/ads-runtime.mjs';
function fixture({client='ca-pub-7796936600916162',slot='5368220518',count=1,existing=[],processed=false}={}){
  const scripts=[...existing];
  const element={dataset:{adClient:client,adSlot:slot},hasAttribute:name=>processed&&name==='data-adsbygoogle-status'};
  const doc={querySelectorAll:selector=>selector==='script[src]'?scripts:Array(count).fill(element),createElement:()=>({}),head:{append:script=>scripts.push(script)}};
  return {doc,win:{},scripts};
}
const allow={approved:true,cmpAllowsRequest:true};
for(const flags of [{},{approved:true},{cmpAllowsRequest:true},{approved:true,cmpAllowsRequest:false}]){
  const f=fixture();
  assert.equal(initializeArticleDisplay({...f,...flags}),false);
  assert.equal(f.scripts.length,0);
  assert.equal(f.win.adsbygoogle,undefined);
}
for(const options of [{client:'other'},{slot:'other'},{count:0},{count:2},{processed:true},{existing:[{src:'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=other'}]}]){
  const f=fixture(options);
  assert.equal(initializeArticleDisplay({...f,...allow}),false);
  assert.equal(f.win.adsbygoogle,undefined);
}
const f=fixture();
assert.equal(initializeArticleDisplay({...f,...allow}),true);
assert.equal(f.scripts.length,1);
assert.equal(f.scripts[0].src,'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7796936600916162');
assert.equal(f.scripts[0].crossOrigin,'anonymous');
assert.equal(f.win.adsbygoogle.length,1);
assert.equal(initializeArticleDisplay({...f,...allow}),false);
assert.equal(f.win.adsbygoogle.length,1);
const existing=fixture({existing:[{src:f.scripts[0].src}]});
assert.equal(initializeArticleDisplay({...existing,...allow}),true);
assert.equal(existing.scripts.length,1);
console.log('Dormant ad runtime checks passed; simulated only, no network calls.');
