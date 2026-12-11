const form=document.querySelector('form[data-calculator]');
if(form){
  const output=document.getElementById('calc-output');
  const error=document.getElementById('calc-error');
  const money=(num,ccy)=>new Intl.NumberFormat('en-US',{style:'currency',currency:ccy,maximumFractionDigits:0}).format(num);
  const render=(items,currency,format=money)=>{
    const wrap=document.createElement('div');wrap.className='results';
    for(const [label,val] of items){const col=document.createElement('div'),b=document.createElement('b'),span=document.createElement('span');b.textContent=format(val,currency);span.textContent=label;col.append(b,span);wrap.append(col);}
    output.replaceChildren(wrap);
  };
  const loanMoney=(num,ccy)=>new Intl.NumberFormat('en-US',{style:'currency',currency:ccy,minimumFractionDigits:2,maximumFractionDigits:2}).format(num);
  const apiMoney=(num,ccy)=>{
    const format=new Intl.NumberFormat('en-US',{style:'currency',currency:ccy,minimumFractionDigits:2,maximumFractionDigits:8});
    return num>0&&num<1e-8?'Less than '+format.format(1e-8):format.format(num);
  };
  const calc=()=>{
    const get=(name)=>Number(form.elements.namedItem(name)?.value ?? 0);
    const typ=form.dataset.calculator,currency=form.elements.namedItem('currency')?.value||'USD';
    const inputs=[...form.querySelectorAll('input[type=number]')];
    if(inputs.some(input=>!input.checkValidity()||!Number.isFinite(Number(input.value)))) { error.hidden=false;error.textContent='Please check the input values and their allowed ranges.';output.replaceChildren();return; }
    error.hidden=true;error.textContent='';
    if(typ==='ai-automation-roi'){
      const hours=get('hours'),hourly=get('hourlyCost'),automated=get('automated'),realized=get('realized'),recurring=get('recurring'),setup=get('setup');
      const recovered=hours*automated/100,value=recovered*hourly*realized/100,net=value-recurring,annualNet=12*net-setup,cost=setup+12*recurring;
      const roi=cost>0?annualNet/cost*100:null,payback=net>0?setup/net:null;
      if([recovered,value,net,annualNet,cost,roi??0,payback??0].some(x=>!Number.isFinite(x)||Math.abs(x)>1e16)){error.hidden=false;error.textContent='This combination gives an impractically large result. Please use smaller inputs.';output.replaceChildren();return;}
      const num=x=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(x);
      const amount=x=>loanMoney(x,currency);
      const months=payback===null?'Not reached':setup===0?'No upfront cost':payback<.01?'Less than 0.01 months':num(payback)+' months';
      render([
        ['Net monthly benefit',amount(net)],['First-year net benefit',amount(annualNet)],
        ['First-year ROI',roi===null?'Undefined (zero cost)':num(roi)+'%'],
        ['Simple payback',months],['Hours recovered per month',num(recovered)+' hours'],
        ['Monthly realized value',amount(value)],['First-year total cost',amount(cost)]
      ],currency,x=>x);
      return;
    }
    if(typ==='ai-api-cost'){
      const input=get('inputTokens')/1e6*get('inputPrice'),generated=get('outputTokens')/1e6*get('outputPrice');
      const requests=get('requests'),days=get('days'),perRequest=input+generated,perDay=perRequest*requests;
      const items=[['Estimated monthly cost',perDay*days],['Cost per request',perRequest],['Daily cost',perDay],['Monthly input cost',input*requests*days],['Monthly output cost',generated*requests*days]];
      if(items.some(x=>!Number.isFinite(x[1])||x[1]<0||x[1]>1e16)){error.hidden=false;error.textContent='This combination gives an impractically large result. Please use smaller inputs.';output.replaceChildren();return;}
      render(items,currency,apiMoney);
      return;
    }
    const P=get('principal'),m=get('monthly'),r=get('rate')/100/12,n=Math.round(get('years')*12);let items=[];
    if(n<=0){error.hidden=false;error.textContent='Please choose a longer time period.';return;}
    const grow=(value)=>Math.pow(1+r,n)*value;
    const annuity=(payment)=>Math.abs(r)<1e-10 ? payment*n : payment*(Math.pow(1+r,n)-1)/r;
    if(typ==='compound-interest'){
      const future=grow(P)+annuity(m),contributions=P+m*n;
      items=[['Estimated balance',future],['Total contributed',contributions],['Estimated interest',future-contributions]];
    }else if(typ==='monthly-investment'){
      const future=annuity(m),contributions=m*n;
      items=[['Estimated future value',future],['Total contributions',contributions],['Estimated growth',future-contributions]];
    }else if(typ==='loan-payment'){
      const monthly=Math.abs(r)<1e-10?P/n:P*r/(1-Math.pow(1+r,-n));
      const total=monthly*n;
      items=[['Monthly payment',monthly],['Total repaid',total],['Total interest',total-P]];
    }else if(typ==='savings-goal'){
      const target=get('target');
      const needed=Math.max(0,(target-grow(P))/(Math.abs(r)<1e-10?n:(Math.pow(1+r,n)-1)/r));
      items=[['Required monthly savings',needed],['Estimated starting balance at goal date',grow(P)],['Target',target]];
    }else if(typ==='investment-fees'){
      // Approximate monthly net rates: assumed nominal annual return minus annual fee, divided by 12.
      // Contributions are added at month end, and the same gross return applies to both funds.
      const project=(fee)=>{
        const net=r-fee/100/12,base=1+net;
        const growth=Math.pow(base,n);
        return P*growth + (Math.abs(net)<1e-10 ? m*n : m*(growth-1)/net);
      };
      const fundA=project(get('feeA')),fundB=project(get('feeB'));
      items=[['Fund A projected value',fundA],['Fund B projected value',fundB],['Difference: A minus B',fundA-fundB]];
    }
    if(items.some(x=>!Number.isFinite(x[1])||Math.abs(x[1])>1e16)){error.hidden=false;error.textContent='This combination gives an impractically large result. Please use smaller inputs.';output.replaceChildren();return;}
    render(items,currency,typ==='loan-payment'?loanMoney:money);
  };
  form.addEventListener('submit',e=>{e.preventDefault();calc();});
  calc();
}
