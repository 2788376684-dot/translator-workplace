'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const lookup=require('../api/parallel-texts.js');
function response(){
 return {setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;}};
}
test('returns canonical document links from fixed indexes and readable excerpts',async t=>{
 const requests=[];
 t.mock.method(globalThis,'fetch',async url=>{
  requests.push(url);
  return {ok:true,json:async()=>url.hostname==='api.crossref.org'?
   {message:{items:[{DOI:'10.1234/museum',title:['Museum Collections'],publisher:'Public Press',abstract:'<p>Conservation guidance.</p>'}]}}:
   {query:{search:[{pageid:42,title:'Collection Care',snippet:'Care for <span>museum objects</span>'}]}}};
 });
 const res=response();
 await lookup({method:'POST',headers:{},body:{language:'法语',queries:['conservation musée','museum care']}},res);
 assert.equal(res.code,200);
 assert.deepEqual(requests.map(url=>url.hostname),['fr.wikipedia.org','api.crossref.org']);
 assert.deepEqual(res.body.sources.map(row=>row.url),['https://fr.wikipedia.org/?curid=42','https://doi.org/10.1234/museum']);
 assert.equal(res.body.sources[0].excerpt,'Care for museum objects');
});
test('requires bounded nonempty search terms',async ()=>{
 const res=response();
 await lookup({method:'POST',headers:{},body:{queries:['   ', 'x'.repeat(151)]}},res);
 assert.equal(res.code,400);
});
