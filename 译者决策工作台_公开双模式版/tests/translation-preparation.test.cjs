'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const prep=require('../translation-preparation.js');
const knowledge=require('../knowledge-core.js');
const project=()=>({id:'p',kind:'text',preparation:{brief:{audience:'同行译者'},briefConfirmed:false,notes:'',references:[],parallelNone:false}});

test('stage readiness requires a confirmed brief and a reference decision',()=>{
 const p=project();
 assert.match(prep.ready(p,[],knowledge),/任务书/);
 p.preparation.briefConfirmed=true;
 assert.match(prep.ready(p,[],knowledge),/平行文本/);
 p.preparation.parallelNone=true;
 assert.equal(prep.ready(p,[],knowledge),'');
 const brief=prep.briefMessage(p);
 assert.match(brief.content,/对谁说：同行译者/);
 assert.match(brief.content,/为什么说：待核实/);
 assert.equal(prep.briefMessage({...p,kind:'parameter'}),null);
});

test('only explicitly selected references are sent, preserving the URL in the audit data',()=>{
 const p=project();
 p.preparation.briefConfirmed=true;
 p.preparation.references=[
  {id:'one',enabled:true,title:'术语表',url:'https://example.com/terms',purpose:'译名',note:'适用于本稿',excerpt:'Official names'},
  {id:'two',enabled:false,title:'私人笔记',note:'留作本人浏览'}
 ];
 const evidence=prep.evidence(p,[],knowledge);
 assert.equal(evidence.length,1);
 assert.match(evidence[0].text,/适用于本稿/);
 const plan=knowledge.prepareRequest([{role:'user',content:'Translate'}],evidence,'model');
 assert.equal(plan.rows[0].url,'https://example.com/terms');
 assert.doesNotMatch(plan.messages[0].content,/https:\/\/example/);
 assert.doesNotMatch(plan.messages[0].content,/私人笔记/);
 p.preparation.references[0].url='javascript:alert(1)';
 assert.match(prep.ready(p,[],knowledge),/网页地址/);
});

test('a selected knowledge chunk is excluded after it is archived or deleted',()=>{
 const p=project();
 p.preparation.briefConfirmed=true;
 const doc=knowledge.makeFile('术语.txt',[{text:'Official style guide',locator:'第 1 行'}],[],'current');
 const lib={id:'lib',files:[knowledge.compact(doc)],name:'客户知识库'};
 const chunk=knowledge.chunksOf(lib)[0];
 p.preparation.references=[{id:'one',enabled:true,title:chunk.source,chunkKey:knowledge.key(chunk)}];
 assert.match(prep.evidence(p,[lib],knowledge)[0].text,/Official style guide/);
 assert.match(prep.ready(p,[],knowledge),/平行文本/);
 const archived=structuredClone(lib);archived.files[0].status='archived';archived.files[0].blocks.forEach(b=>b.status='archived');
 assert.deepEqual(prep.evidence(p,[archived],knowledge),[]);
});

test('a selected public URL works without an abstract and can be deselected',()=>{
 const p=project();
 p.preparation.briefConfirmed=true;
 const ref={id:'public',title:'AI research',url:'https://example.org/ai',enabled:true};
 p.preparation.references=[ref];
 assert.equal(prep.ready(p,[],knowledge),'');
 assert.equal(prep.evidence(p,[],knowledge)[0].url,ref.url);
 ref.enabled=false;
 assert.deepEqual(prep.evidence(p,[],knowledge),[]);
});
