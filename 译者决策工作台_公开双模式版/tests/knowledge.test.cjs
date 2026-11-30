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
