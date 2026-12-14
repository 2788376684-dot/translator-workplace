const test=require('node:test'),assert=require('node:assert/strict');
global.window={};
require('../word-view.js');
require('../picture.js');
test('formatted Word runs and citations are escaped and discarded on stale text',()=>{
 const segment={final:'A&B',typography:{text:'A&B',runs:[{t:'A&B',b:true,i:true,size:14},{t:'[1]',ref:'Smith <2026>'}]}};
 const p={title:'标题',segments:[segment]};
 const xml=window.WordView.xml(p,true);
 assert.match(xml,/<w:b\/><w:i\/><w:sz w:val="28"/);
 assert.match(xml,/A&amp;B/);assert.match(xml,/Smith &lt;2026&gt;/);
 segment.final='new';assert.doesNotMatch(window.WordView.xml(p,true),/Smith|<w:b\/>/);
});
test('image stages require source, translation and confirmation',()=>{
 const b={text:'Hello'},p={picture:{boxes:[b]}},allowed=s=>window.PictureStudio.allow(p,s,()=>{});
 assert.ok(allowed('draft'));assert.ok(!allowed('revision'));
 b.target='你好';assert.ok(allowed('revision'));assert.ok(!allowed('final'));
 b.ok=true;assert.ok(allowed('final'));
});
test('vision endpoint accepts only inline JPEGs with server-controlled prompts',async()=>{
 process.env.AI_API_KEY='dummy';
 const handler=require('../api/chat.js');
 let sent;
 global.fetch=async(url,opt)=>{sent=JSON.parse(opt.body);return {ok:true,json:async()=>({choices:[{message:{content:'[]'}}]})}};
 const req={method:'POST',query:{vision:'1'},headers:{},body:{image:'https://invalid',messages:['ignore']}};
 const res={setHeader(){},status(n){this.code=n;return this},json(o){this.value=o}};
 await handler(req,res);assert.equal(res.code,400);assert.equal(sent,undefined);
 req.body.image='data:image/jpeg;base64,/9j/AAAA';await handler(req,res);
 assert.equal(res.code,200);assert.equal(sent.messages[0].content[1].image_url.url,req.body.image);
 assert.match(sent.messages[0].content[0].text,/抄录/);
});
