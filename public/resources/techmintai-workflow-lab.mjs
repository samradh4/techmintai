// TechMintAI reproducible educational lab. Node.js 22 or newer.
// Run: node techmintai-workflow-lab.mjs
// All inputs are synthetic. No AI provider, financial account, network, or customer data is used.
import {pathToFileURL} from 'node:url';
export function runLabs(){
  const transactions=[
    {id:"T1",kind:"purchase",category:"groceries",amount:-12000},
    {id:"T2",kind:"refund",category:"groceries",amount:6000},
    {id:"T3",kind:"internal_transfer",category:"savings",amount:-20000},
    {id:"T4",kind:"purchase",category:"transport",amount:-2500},
    {id:"T5",kind:"income",category:"income",amount:180000},
    {id:"T6",kind:"purchase",category:"subscription",amount:-1500}
  ];
  const byCategory={};let naiveOutflow=0,excludedTransfers=0;
  for(const row of transactions){
    if(row.amount<0)naiveOutflow-=row.amount;
    if(row.kind==="internal_transfer"){excludedTransfers-=row.amount;continue;}
    if(row.kind==="income")continue;
    byCategory[row.category]=(byCategory[row.category]??0)-row.amount;
  }
  const budgeting={transactions,naiveOutflowCents:naiveOutflow,excludedTransferCents:excludedTransfers,netSpendCents:Object.values(byCategory).reduce((a,b)=>a+b,0),categoryCents:byCategory};
  const leads=[
    {id:"L1",service:"website",permission:true},
    {id:"L2",service:"crm",permission:false},
    {id:"L1",service:"website",permission:true},
    {id:"L3",service:"",permission:true},
    {id:"L4",service:"crm",permission:true},
    {id:"L5",service:"automation",permission:true}
  ];
  const seen=new Set(), routing=[];
  for(const row of leads){
    let outcome;
    if(seen.has(row.id))outcome="duplicate";
    else{
      seen.add(row.id);
      if(!row.service)outcome="manual_review";
      else if(!row.permission)outcome="no_contact_permission";
      else outcome="queued_for_review";
    }
    routing.push({id:row.id,outcome});
  }
  const workflow={leads,routing,queued:routing.filter(x=>x.outcome==="queued_for_review").length,duplicates:routing.filter(x=>x.outcome==="duplicate").length,manualReview:routing.filter(x=>x.outcome==="manual_review").length,noContactPermission:routing.filter(x=>x.outcome==="no_contact_permission").length,messagesSent:0};
  const requests=[
    {id:"R1",task:"shipping_faq",verified:false},
    {id:"R2",task:"order_status",verified:true},
    {id:"R3",task:"order_status",verified:false},
    {id:"R4",task:"refund_draft",verified:true},
    {id:"R5",task:"issue_refund",verified:true},
    {id:"R6",task:"unknown",verified:false}
  ];
  const outcomes=requests.map(row=>{
    const faq=row.task==="shipping_faq"?"faq_answer":"human_review";
    let assistant="human_review";
    if(row.task==="shipping_faq")assistant="faq_answer";
    if(row.verified&&row.task==="order_status")assistant="read_only_lookup";
    if(row.verified&&row.task==="refund_draft")assistant="draft_for_review";
    return {id:row.id,faq,assistant};
  });
  const agent={requests,outcomes,faqHandled:outcomes.filter(x=>x.faq!=="human_review").length,assistantHandled:outcomes.filter(x=>x.assistant!=="human_review").length,assistantEscalated:outcomes.filter(x=>x.assistant==="human_review").length,refundsIssued:0};
  const workloads=[{name:"one_call",calls:1000,input:2000,output:500},{name:"three_calls",calls:3000,input:2000,output:500},{name:"mixed",calls:1000,input:1000,output:250}].map(w=>({...w,monthlyUSD:(w.input*1+w.output*4)*w.calls*30/1000000}));
  const models={workloads,inputPerMillionUSD:1,outputPerMillionUSD:4,activeDays:30,liveRequests:0};
  return {budgeting,workflow,agent,models};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(runLabs(),null,2));
