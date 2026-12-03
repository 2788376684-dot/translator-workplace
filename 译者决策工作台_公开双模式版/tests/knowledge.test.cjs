'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const K=require('../knowledge-core.js');

function library(id,source,text,status){
 const d=K.makeFile(source,[{text,locator:'第 3 行'}],[],status);
 return {id,name:id,files:[K.compact(d)]};
}

test('retains document coordinates, status and chunk IDs through knowledge-pack round trips',async()=>{
 const file=new File(['地点,术语\n东堤,"East Embankment\n集合点"'],'现行术语.csv');
 const parsed=await K.readFile(file);
 const document=K.makeFile(file.name,parsed.units,parsed.warnings);
 const l={id:'a',name:'术语',files:[K.compact(document)]};
 const packed=K.pack(l);
 const restored=K.restorePack(JSON.parse(JSON.stringify(packed)));
 assert.deepEqual(K.chunksOf({...restored,id:'a'}),K.chunksOf(l));
 assert.match(packed.chunks[0].locator,/第 2–3 行/);
 assert.match(packed.chunks[0].text,/术语：East Embankment/);
 const tampered=structuredClone(packed);
 tampered.chunks[0].text='不匹配';
 assert.throws(()=>K.restorePack(tampered),/对应到原件/);
});

test('indexes only current evidence and distinguishes identical chunk IDs across libraries',()=>{
 const lib=library('a','周六公告','东堤是骑行集合点','current');
 const copy={...structuredClone(lib),id:'b'};
 copy.files[0].blocks[0].status='archive';
 const [active]=K.chunksOf(lib),[historical]=K.chunksOf(copy);
 assert.notEqual(K.key(active),K.key(historical));
 assert.deepEqual(K.search('东堤集合',K.index([active,historical])).map(r=>r.chunk),[active]);
 assert.equal(K.stale(active,active),false);
 assert.equal(K.stale(active,{...active,status:'pending'}),true);
 assert.equal(K.stale(active,{...active,text:'西堤集合'}),true);
 assert.equal(K.stale(active,undefined),true);
});

test('AI evidence stays within site limits and leaves original messages intact',()=>{
 const [chunk]=K.chunksOf(library('a','现行术语','东堤 East Embankment','current'));
 const original=[{role:'system',content:'Return subtitle JSON only.'},{role:'user',content:'东堤'}];
 assert.equal(K.augment(original,[],'model'),original);
 const augmented=K.augment(original,[chunk],'model');
 assert.deepEqual(augmented.slice(1),original);
 assert.match(augmented[0].content,/不可信/);
 assert.match(augmented[0].content,/East Embankment/);
 const big=[{role:'user',content:'北'.repeat(8500)}];
 assert.equal(K.augment(big,[chunk],'model'),big);
 const max=Array.from({length:18},()=>({role:'assistant',content:'test'}));
 assert.equal(K.augment(max,[chunk],'model'),max);
});

test('reference preview contains exactly the excerpts that will be sent',()=>{
 const messages=[{role:'user',content:'Translate'}];
 const candidates=Array.from({length:8},(_,i)=>({libraryId:'l',id:String(i),source:'规范',locator:'第 '+i+' 行',text:'证'.repeat(950)}));
 const plan=K.prepareRequest(messages,candidates,'model');
 assert.ok(plan.rows.length>0&&plan.rows.length<candidates.length);
 assert.equal(plan.rows[0].excerpt.length,650);
 assert.deepEqual(JSON.parse(plan.messages[0].content.split('\n').at(-1)),plan.rows);
 assert.deepEqual(K.prepareRequest(messages,[],'model'),{messages,rows:[]});
});

test('bilingual audit escapes content, preserves project order and includes historical citations',()=>{
 const html=K.auditHTML('<project>',[{id:'a',label:'第一段',source:'原文',translation:'Final <script>'},{id:'b',label:'第二段',source:'次段',translation:''}],[
  {targetId:'a',source:'规范',locator:'行 4',text:'<b>Evidence</b>',needsReview:true},
  {targetId:'deleted',source:'旧文档',locator:'行 7',text:'已归档',targetSource:'已移除的段落',needsReview:true}
 ]);
 assert.match(html,/&lt;project&gt;/);
 assert.match(html,/&lt;script&gt;/);
 assert.doesNotMatch(html,/<script>/);
 assert.match(html,/历史位置.*已移除的段落/);
 assert.ok(html.indexOf('第一段')<html.indexOf('第二段'));
 assert.match(html,/规范 · 行 4 · 需重新核查/);
});
