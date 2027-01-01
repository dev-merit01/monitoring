import {test} from "node:test";
import assert from "node:assert/strict";
import {seedPilot} from "../apps/web/pilot/data/seed";
import {execute} from "../apps/web/pilot/services";
import {checkpoints,workingDate} from "../apps/web/pilot/utils/workflow";
import {evaluate,summarize} from "../apps/web/pilot/utils/scoring";
test("pilot reference scores and weighting remain unchanged",()=>{
 const s=seedPilot();
 const ceo=summarize(s.indicators.filter(i=>i.contract==="CEO").map(i=>evaluate(s,i,3)));
 const bc=summarize(s.indicators.filter(i=>i.contract==="BC").map(i=>evaluate(s,i,"H1")));
 assert.equal(s.indicators.length,73);assert.equal(ceo.total,100);assert.equal(bc.total,103);
 assert.equal(ceo.score?.toFixed(2),"4.52");assert.equal(bc.score?.toFixed(2),"3.49");
});
test("working days respect weekends and configured closures",()=>{
 assert.equal(workingDate("2026-10-02",1,["2026-10-05"]),"2026-10-06");
 assert.equal(checkpoints({quarter:3,asOf:"2026-10-20",holidays:[]}).submission,"2026-10-14");
});
test("automation is repeatable without duplicate events or returns",async()=>{
 const s=seedPilot(),a=await execute(s,{type:"automation"},"pilot"),b=await execute(a,{type:"automation"},"pilot");
 assert.equal(a.workflow.length,b.workflow.length);assert.equal(a.returns.length,b.returns.length);
});
test("request acceptance links source without modifying score inputs",async()=>{
 const s=seedPilot(),r=s.requests.find(r=>r.status==="Submitted")!;
 const a=await execute(s,{type:"request-action",id:r.id,action:"accept",note:"Ledger checked",source:r.source},"pilot");
 assert.equal(a.requests.find(v=>v.id===r.id)?.status,"Verified");
 assert.ok(a.sources.some(v=>v.requestId===r.id));assert.deepEqual(a.returns,s.returns);assert.deepEqual(a.ratings,s.ratings);
});
test("direct submission bypassing head approval is rejected",async()=>{
 const s=seedPilot(); await assert.rejects(execute(s,{type:"returns",rows:[],stage:"Pending"},"pilot"),/department head/);
});
