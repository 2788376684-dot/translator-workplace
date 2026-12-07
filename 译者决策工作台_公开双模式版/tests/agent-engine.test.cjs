'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../agent-engine.js');

const parse=(decisions,indices)=>engine.workspaceDecisions({decisions},indices);

test('validates that every requested sentence has a unique decision',()=>{
 const one={index:1,action:'accept',issues:[]};
 const two={index:2,action:'keep',issues:[]};
 for(const rows of [[one],[one,one],[two,{...one,index:3}]]){
  assert.throws(()=>parse(rows,[1,2]),/编号|句数/);
 }
 assert.equal(parse([two,one],[1,2]).get(1).action,'accept');
});

test('retains severity and requires content for edits and follow-up',()=>{
 const issue={level:'high',question:'核对正式名称'};
 assert.deepEqual(parse([{index:1,action:'keep',issues:[issue]}],[1]).get(1).issues,[issue]);
 const ask=parse([{index:1,action:'ask',question:'核对语境',issues:[]}],[1]).get(1);
 assert.deepEqual(ask.issues,[{level:'medium',question:'核对语境'}]);
 for(const row of [{action:'custom',translation:''},{action:'ask',question:''},{action:'accept',issues:[{...issue,level:'other'}]}]){
  assert.throws(()=>parse([{index:1,issues:[],...row}],[1]),/等级有误/);
 }
});

test('legacy Agent results remain readable without changing stored decisions',()=>{
 const legacy={translation:'Earlier translation.',issues:[{question:'名称？',resolution:'Checked'}]};
 assert.equal(engine.translation(legacy),'Earlier translation.');
 assert.deepEqual(engine.issues(legacy),legacy.issues);
 const grouped={units:[{translation:'One.',issues:[{question:'来源？'}]},{translation:'Two.',issues:[]}]};
 assert.equal(engine.translation(grouped),'One. Two.');
 assert.deepEqual(engine.issues(grouped),[{question:'来源？'}]);
});
