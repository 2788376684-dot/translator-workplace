'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path'),vm=require('node:vm');
const root=join(__dirname,'..'),read=x=>readFileSync(join(root,x),'utf8');
const source=read('transhelper-export-scope.js');
const shell=read('atelier.html'),css=read('transhelper-export-scope.css');
const begin=source.indexOf('const escapeHtml='),end=source.indexOf('function renderScope()',begin);
assert.ok(begin>=0&&end>begin,'archive helpers available');
const api=vm.runInNewContext(source.slice(begin,end)+'\n({projectArchive,lines,docxArchive,zipStore,exportHtml})',{
 TextEncoder,TextDecoder,Uint8Array,Date,console
});
const sample={title:'Novel & <Poem>',sourceLang:'中文',targetLang:'英语',kind:'text',terms:[{source:'羹',targets:['soup']}],segments:[{
 source:'原文一。',draft:'初稿一。',revision:'二稿一。',final:'终稿一。',
 reviewPromptUsed:'请核对搭配',reviewDecisions:[{old:'初稿一。',proposed:'建议一。',reason:'搭配更自然',
 choice:'keep',questionNote:'词义待考',qa:[{role:'user',text:'为什么修改？'},{role:'assistant',text:'语境原因'}]}],
 chat:[{role:'user',stage:'final',text:'解释语气'},{role:'assistant',stage:'final',text:'语气较轻'}],
 history:[{at:'2026-11-06',why:'人工保存',text:'旧版终稿'}],
 issues:['核对疑问'],qa:{time:'21:00',problems:[]}
}]};
test('archive preserves actual source, drafts, decisions, chat and final',()=>{
 const a=api.projectArchive(sample),text=api.lines(a);
 for(const v of ['原文一。','初稿一。','二稿一。','终稿一。','建议一。','搭配更自然',
 '词义待考','为什么修改？','解释语气','旧版终稿','请核对搭配']){
  assert.ok(text.includes(v),'archive missing '+v);
 }
 assert.ok(!JSON.stringify(a).includes('apiKey'));
 assert.ok(a.project.segments[0].aiSuggestions.length===1);
});
test('Word DOCX and combined ZIP have valid ZIP signatures and embedded document',()=>{
 const a=api.projectArchive(sample);
 const word=api.docxArchive(a);
 assert.equal(word[0],0x50);assert.equal(word[1],0x4b);
 assert.equal(word[word.length-22],0x50);
 const visible=new TextDecoder().decode(word);
 assert.ok(visible.includes('word/document.xml'));
 assert.ok(visible.includes('word/styles.xml'));
 assert.ok(visible.includes('<w:document'));
 assert.ok(visible.includes('Times New Roman'));
 assert.ok(visible.includes('SimSun'));
 const zip=api.zipStore([['archive.txt',api.lines(a)],['archive.json',JSON.stringify(a)]]);
 const bundle=new TextDecoder().decode(zip);
 assert.ok(bundle.includes('archive.txt'));
 assert.ok(bundle.includes('archive.json'));
});
test('HTML escapes text and export UI offers two distinct scopes with original formats protected',()=>{
 const a=api.projectArchive(sample),html=api.exportHtml(a);
 assert.ok(html.includes('&lt;Poem&gt;'));
 assert.ok(!html.includes('<Poem>'));
 assert.match(source,/仅终稿/);
 assert.match(source,/完整翻译档案/);
 assert.match(source,/data-export/);
 assert.match(source,/th-export-advanced/);
 assert.match(source,/原版格式/);
 assert.match(source,/\['zip','完整档案 ZIP'\]/);
 assert.match(css,/export-row\[hidden\]/);
 assert.match(shell,/transhelper-export-scope\.js/);
 assert.match(shell,/transhelper-export-scope\.css/);
});
test('Agent evidence survives Word export even for legacy unchanged sentences',()=>{
 const p=structuredClone(sample),r=p.segments[0].reviewDecisions[0];
 p.agentWork={mode:'full',state:'complete',log:[{at:'11:00',message:'已锁定二稿',details:{sources:[{id:'B',text:'private excerpt',cited:true}]}}]};
 Object.assign(r,{proposed:r.old,reason:'',agentDecision:{action:'custom',reason:'原文限定了适用对象',issues:[{level:'high',question:'指代存疑',resolution:'已处理'}]},qa:[{role:'agent',text:'是否限定范围？'}]});
 const a=api.projectArchive(p),word=new TextDecoder().decode(api.docxArchive(a));
 for(const v of ['完全 Agent 模式','保留理由：审校环节未记录','Agent 决策依据：原文限定了适用对象','Agent 执行结果：保留初译','已处理','Agent追问记录','已锁定二稿','引用资料编号：B'])assert.ok(word.includes(v),v);
 assert.doesNotMatch(word,/private excerpt|译者决策：keep/);
 Object.assign(r,{decisionBy:'translator',choice:'custom',custom:'我的译文',translatorReason:'需明确主语'});
 assert.match(api.lines(api.projectArchive(p)),/译者决策：改写[\s\S]*译者决策理由：需明确主语/);
});
