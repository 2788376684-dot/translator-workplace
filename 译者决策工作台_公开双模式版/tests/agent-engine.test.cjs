'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../agent-engine.js');
const split=source=>[...new Intl.Segmenter('zh',{granularity:'sentence'}).segment(source)].map(s=>({start:s.index}));

const segment=(id,fields={})=>({id,source:'翻译原文 '+id,draftInput:'',draft:'',revInput:'',revision:'',final:'',history:[],reviewDecisions:[],...fields});
const project=segments=>({kind:'text',sourceLang:'中文',targetLang:'英语',mode:'default',terms:[],segments});

test('continues from a saved draft after a failed review and records its request evidence',async()=>{
 const p=project([segment('one')]);
 const job={total:1,items:[]};
 const config={project:p,rows:engine.plan(p),job,split,checkpoint:()=>{},check:async()=>{}};
 const reference={id:'ref',source:'客户术语表',locator:'第 3 行',excerpt:'Official term'};
 await engine.run({...config,request:async(messages,_t,targets,onEvidence)=>{
  assert.deepEqual(targets,[{id:'one',source:p.segments[0].source}]);
  onEvidence([reference]);
  if(JSON.parse(messages[1].content).draft)throw Error('模型暂时不可用');
  return 'A draft.';
 }});
 assert.equal(job.status,'failed');
 assert.equal(job.items[0].draft,'A draft.');
 let requests=0;
 await engine.run({...config,request:async messages=>{
  requests++;
  assert.equal(JSON.parse(messages[1].content).draft,'A draft.');
  return JSON.stringify({sentences:[{index:1,translation:'Reviewed.',issues:['核对名称']}]});
 }});
 assert.equal(requests,1);
 assert.deepEqual(job.items[0].evidence,[reference]);
 assert.equal(engine.ready(job),false);
 assert.equal(job.items[0].units[0].source,p.segments[0].source);
 assert.ok(job.log.some(entry=>entry.event==='failed'&&entry.phase==='review'));
 assert.ok(job.log.some(entry=>entry.event==='resume'));
 assert.ok(job.log.some(entry=>entry.event==='request'&&entry.evidence===1));
 job.items[0].units[0].confirmed=true;
 assert.equal(engine.ready(job),true);
});

test('copying confirmed results protects manual drafts and final versions',()=>{
 const p=project([
  segment('locked',{draft:'Original manual draft'}),
  segment('editing',{draft:'Other draft',revInput:'Unfinished manual review'}),
  segment('finalized',{final:'Existing final',history:[{text:'Existing final'}]})
 ]);
 const protectedRows=structuredClone(p.segments.slice(1));
 const job={status:'complete',total:3,items:p.segments.map(s=>({
  id:s.id,draft:s.draft,units:[{source:s.source,translation:'Edited candidate',issues:[]}]
 }))};
 assert.deepEqual(engine.apply(p,job,'2026-12-07'),{applied:1,skipped:2});
 assert.equal(p.segments[0].draft,'Original manual draft');
 assert.equal(p.segments[0].revision,'Edited candidate');
 assert.equal(p.segments[0].final,'Edited candidate');
 assert.deepEqual(p.segments.slice(1),protectedRows);
});

test('pausing after an in-flight draft preserves it without starting the review',async()=>{
 const p=project([segment('one')]);
 const job={total:1,items:[]};
 let stopped=false;
 let requests=0;
 await engine.run({
  project:p,rows:engine.plan(p),job,split,checkpoint:()=>{},
  check:async(beforeRequest=true)=>{
   if(stopped&&beforeRequest)throw Object.assign(Error('任务已暂停'),{code:'AGENT_STOPPED'});
  },
  request:async()=>{requests++;stopped=true;return 'The draft is saved.';}
 });
 assert.equal(requests,1);
 assert.equal(job.status,'paused');
 assert.equal(job.items[0].draft,'The draft is saved.');
 assert.equal(engine.ready(job),false);
});

test('rejects missing, duplicated and out-of-order alignment without guessing source',()=>{
 const originals=['甲句。','乙句。'];
 const first={index:1,translation:'First.',issues:[]};
 const second={index:2,translation:'Second!',issues:['核对专名']};
 const parse=sentences=>engine.parseReview(JSON.stringify({sentences}),originals);
 for(const response of [[first],[first,first],[second,first]])assert.throws(()=>parse(response),/句数|编号/);
 const units=parse([{...first,source:'模型伪造原句'},second]);
 assert.deepEqual(units.map(unit=>unit.source),originals);
 assert.equal(engine.translation({units}), 'First. Second!');
 const job={status:'complete',total:1,items:[{units}]};
 units[1].issues[0].resolution='已查证';
 assert.equal(engine.ready(job),false,'a note alone does not confirm a flagged sentence');
 units[1].confirmed=true;
 assert.equal(engine.ready(job),true);
 units[1].translation='';
 assert.equal(engine.ready(job),false);
});

test('previously delivered paragraph-level runs keep their translation and confirmation',()=>{
 const item={translation:'Earlier translation.',issues:[{resolution:'Checked'}]};
 assert.equal(engine.reviewed(item),true);
 assert.equal(engine.ready({status:'complete',total:1,items:[item]}),true);
 assert.equal(engine.translation(item),'Earlier translation.');
});
