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
test('quotation checks distinguish prose from code, URLs, measurements and English curly quotes',()=>{
 const page=require('node:fs').readFileSync(require('node:path').join(__dirname,'../atelier-core.html'),'utf8');
 const issues=require('node:vm').runInNewContext('('+page.slice(page.indexOf('function punctuationIssues('),page.indexOf('function checkQA(s)'))+')');
 for(const s of ['He said, “It’s fine.”','A 12" screen.','Visit https://example.org/abc，def','`a，b`'])assert.equal(issues(s,'英语').length,0);
 assert.equal(issues('他说：“音乐很好。”','中文').length,0);
 assert.ok(issues('他说,"音乐很好"','中文').length);
 assert.ok(issues('Hello，world。','英语').length);
 assert.ok(issues('“Hello','英语').length);
});
test('picture direction follows OCR, including legacy Chinese images with English defaults',()=>{
 const api=window.PictureStudio;
 const p={sourceLang:'英语',targetLang:'中文',picture:{boxes:[{text:'图片识别',target:'图片识别'}]}};
 api.inferDirection(p);
 assert.deepEqual([p.sourceLang,p.targetLang],['中文','英语']);
 assert.equal(api.allow(p,'revision',()=>{}),false);
 assert.equal(api.wrongLanguage('图片识别','图片文字识别','英语'),true);
 assert.equal(api.wrongLanguage('图片识别','Image recognition','英语'),false);
 assert.equal(api.wrongLanguage('ISO 9001','ISO 9001','英语'),false);
 p.picture.boxes=[{text:'Image recognition'}];
 api.inferDirection(p);
 assert.deepEqual([p.sourceLang,p.targetLang],['英语','中文']);
 p.picture.boxes=[{text:'图片识别'}];p.targetLang='法语';
 api.inferDirection(p);
 assert.deepEqual([p.sourceLang,p.targetLang],['中文','法语']);
 p.picture.directionSet=true;p.sourceLang='日语';api.inferDirection(p);
 assert.equal(p.sourceLang,'日语');
});
