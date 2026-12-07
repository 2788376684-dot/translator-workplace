/* Shared library management and project evidence controls. */
(function(root){
'use strict';
const K=root.TWKnowledge;
const empty=[];
const node=(tag,text,cls)=>{
 const el=document.createElement(tag);
 if(text!==undefined)el.textContent=text;
 if(cls)el.className=cls;
 return el;
};
const button=(text,action)=>{
 const el=node('button',text,'btn');
 el.type='button';
 el.onclick=action;
 return el;
};
const input=(label,type='text')=>{
 const el=node('input');
 el.type=type;
 el.setAttribute('aria-label',label);
 return el;
};
const select=(label,options)=>{
 const el=node('select');
 el.setAttribute('aria-label',label);
 for(const [value,name] of options){
  const opt=node('option',name);
  opt.value=value;
  el.append(opt);
 }
 return el;
};
const details=(label,...content)=>{
 const el=node('details');
 el.append(node('summary',label),...content);
 return el;
};
const checkbox=(text,checked,change)=>{
 const label=node('label');
 const el=input(text,'checkbox');
 el.checked=checked;
 el.onchange=()=>change(el.checked);
 label.append(el,document.createTextNode(' '+text));
 return label;
};
function download(name,value,type='json'){
 const json=type==='json';
 const url=URL.createObjectURL(new Blob([json?JSON.stringify(value,null,2):value],{type:json?'application/json;charset=utf-8':'text/html;charset=utf-8'}));
 const link=node('a');
 link.href=url;
 link.download=name.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')+'.'+type;
 document.body.append(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

root.TWKnowledgeWorkbench=function({state,project,targets,stage,persist,toast,writeWorkspace,openAssociation,auditTargets=targets}){
 const view=document.getElementById('knowledgeEvidence');
 const dialog=document.getElementById('knowledgeManager');
 const body=document.getElementById('knowledgeManagerBody');
 const status=document.getElementById('knowledgeManagerStatus');
 const libraries=()=>Array.isArray(state().knowledgeLibraries)?state().knowledgeLibraries:empty;
 let selected,documentId,scope,defaultTargetId,targetId,manualQuery=null,queryDraft='',cached,prepared,targetSignature;
 let busy=false,browse='related';
 const reviewRequests=new WeakSet(),lastRequests=new WeakMap();
 function build(){
  const all=libraries();
  if(cached!==all){
   cached=all;
   const chunks=all.flatMap(K.chunksOf);
   prepared={chunks:new Map(chunks.map(c=>[K.key(c),c])),indexes:new Map()};
  }
  return prepared;
 }
 function store(candidate){
  const raw=JSON.stringify(candidate);
  if(raw.length>1_600_000 || new TextEncoder().encode(JSON.stringify({payload:{workspace:raw}})).length>1_990_000){
   throw Error('知识库与项目合计超出云备份容量。请先导出资料包，再移除不使用的资料。');
  }
  writeWorkspace(raw);
 }
 function commit(next){
  store({...state(),knowledgeLibraries:next});
  state().knowledgeLibraries=next;
  persist();
  renderPanel();
 }
 const getLibrary=()=>libraries().find(l=>l.id===selected);
 function updateLibrary(next){
  commit(libraries().map(l=>l.id===next.id?next:l));
 }
 function addLibrary(name,files=[]){
  const lib={id:crypto.randomUUID(),name,files:files.map(K.compact)};
  commit([...libraries(),lib]);
  selected=lib.id;
  documentId=null;
 }
 function action(task){
  return async ()=>{
   if(busy)return;
   busy=true;
   status.textContent='';
   try{await task();renderManager();}catch(error){status.textContent=error.message;}
   finally{busy=false;}
  };
 }
 async function readImports(files,id){
  const imported=[],errors=[];
  for(const file of files){
   try{
    const {units,warnings}=await K.readFile(file);
    imported.push(K.compact(K.makeFile(file.name,units,warnings)));
   }catch(error){errors.push(file.name+'：'+error.message);}
  }
  const library=libraries().find(l=>l.id===id);
  if(!library)throw Error('知识库已删除，未导入文件。');
  if(imported.length){
   updateLibrary({...library,files:[...library.files,...imported]});
   if(selected===id)documentId=imported[0].key;
  }
  status.textContent=[imported.length?'已导入 '+imported.length+' 份资料':'',...errors].filter(Boolean).join('；');
 }
 function openOriginal(chunk){
  const lib=libraries().find(l=>l.id===chunk.libraryId);
  const file=lib?.files.find(d=>d.key===chunk.documentId);
  const original=document.getElementById('knowledgeOriginal');
  const content=document.getElementById('knowledgeOriginalBody');
  content.replaceChildren(node('strong',chunk.source+' · '+chunk.locator));
  const current=build().chunks.get(K.key(chunk));
  const storedBlock=file?.blocks.find(b=>b.id===chunk.id);
  if(!storedBlock||!current||current.text!==chunk.text||current.locator!==chunk.locator){
   content.append(node('p','原件已更新或移除，以下为保留的引用。'),node('pre',chunk.text));
  }else{
   const d=K.materialize(file);
   const [start,end]=K.range(d,storedBlock.start,storedBlock.end);
   for(const u of d.units.slice(Math.max(0,start-1),end+2)){
    const p=node('pre');
    if(u.end<=storedBlock.start||u.start>=storedBlock.end)p.textContent=u.text;
    else{
     p.append(d.raw.slice(u.start,Math.max(u.start,storedBlock.start)).join(''),
      node('mark',d.raw.slice(Math.max(u.start,storedBlock.start),Math.min(u.end,storedBlock.end)).join('')),
      d.raw.slice(Math.min(u.end,storedBlock.end),u.end).join(''));
    }
    content.append(node('small',u.locator,'muted'),p);
   }
  }
  original.showModal();
 }
 function renderDocument(lib,file){
  const d=K.materialize(file);
  const update=update=>updateLibrary({...lib,files:lib.files.map(f=>f.key===d.key?K.compact(update):f)});
  const mode=select('切块方式',[['structure','按文档结构'],['fixed','固定长度'],['overlap','重叠切块']]);
  mode.value=d.mode;
  const size=input('每块字数','number');
  size.value=d.size;
  size.min=12;size.max=2000;
  const overlap=input('重叠字数','number');
  overlap.value=d.overlap;
  overlap.min=1;overlap.max=1999;
  const flags=select('全部块的状态',Object.entries(K.states));
  flags.value=d.status;
  const toolbar=node('div',undefined,'knowledge-row');
  toolbar.append(mode,size,overlap,button('重新切块',action(()=>{
   const n=Number(size.value),o=Number(overlap.value);
   if(!Number.isInteger(n)||n<12||n>2000||!Number.isInteger(o)||o<1||o>=n)throw Error('每块长度需为 12–2000 字，重叠字数须小于块长。');
   const next={...d,mode:mode.value,size:n,overlap:o};
   const prior=new Map(d.blocks.map(b=>[b.start+':'+b.end,b]));
   next.blocks=K.segment(next).map(b=>{
    const exact=prior.get(b.start+':'+b.end);
    if(exact)return exact;
    const covered=d.blocks.filter(old=>old.start<b.end&&old.end>b.start);
    const states=new Set(covered.map(old=>old.status));
    return {...b,status:states.size===1?covered[0].status:'pending'};
   });
   update(next);
  })),flags,button('统一状态',action(()=>update({...d,status:flags.value,blocks:d.blocks.map(b=>({...b,status:flags.value}))}))),
   button('移除原件',action(()=>{
    if(confirm('移除此资料及其知识块？已采用的历史引用仍可查看。'))updateLibrary({...lib,files:lib.files.filter(f=>f.key!==d.key)});
   })));
  const list=node('section');
  const pageSize=30;
  let offset=0;
  const renderBlocks=()=>{
   list.replaceChildren();
   for(const b of d.blocks.slice(offset,offset+pageSize)){
    const chunk={libraryId:lib.id,documentId:d.key,id:b.id,source:d.source,locator:K.locator(d,b),text:K.slice(d,b)};
    const label=input('知识块标签');
    label.value=b.label;
    const flag=select('知识块状态',Object.entries(K.states));
    flag.value=b.status;
    const tools=node('div',undefined,'knowledge-row');
    tools.append(label,flag,button('保存',action(()=>{
     update({...d,blocks:d.blocks.map(x=>x.id===b.id?{...x,label:label.value.trim().slice(0,150),status:flag.value}:x)});
    })),button('查看原处',()=>openOriginal(chunk)));
    const next=d.blocks[d.blocks.indexOf(b)+1];
    if(next)tools.append(button('合并下一块',action(()=>{
     const merged=K.makeBlock(d,b.start,Math.max(b.end,next.end),b.label,b.status===next.status?b.status:'pending');
     update({...d,blocks:d.blocks.flatMap(x=>x===b?[merged]:x===next?[]:[x])});
    })));
    const position=input('在第几个字后切分','number');
    position.min=1;
    position.max=b.end-b.start-1;
    position.placeholder='切分位置';
    if(b.end-b.start>1)tools.append(position,button('拆分',action(()=>{
     const offset=Number(position.value);
     if(!Number.isInteger(offset)||offset<=0||offset>=b.end-b.start)throw Error('切分位置须在知识块正文内。');
     const point=b.start+offset;
     const parts=[K.makeBlock(d,b.start,point,b.label,b.status),K.makeBlock(d,point,b.end,b.label,b.status)];
     if(parts.some(x=>!x))throw Error('拆分后的两块都需要正文。');
     update({...d,blocks:d.blocks.flatMap(x=>x===b?parts:[x])});
    })));
    list.append(details(chunk.locator+' · '+K.states[b.status],node('pre',chunk.text),tools));
   }
   if(d.blocks.length>pageSize){
    const navigation=node('div',undefined,'knowledge-row');
    const previous=button('上一页',()=>{offset-=pageSize;renderBlocks();});
    const next=button('下一页',()=>{offset+=pageSize;renderBlocks();});
    previous.disabled=offset===0;
    next.disabled=offset+pageSize>=d.blocks.length;
    navigation.append(previous,node('span',offset+1+'–'+Math.min(offset+pageSize,d.blocks.length)+' / '+d.blocks.length),next);
    list.append(navigation);
   }
  };
  renderBlocks();
  body.append(toolbar);
  if(d.warnings.length)body.append(node('p',d.warnings.join(' '),'muted'));
  body.append(list);
 }
 function renderManager(){
  body.replaceChildren();
  const toolbar=node('div',undefined,'knowledge-row');
  const all=libraries();
  const lib=getLibrary()||all[0];
  selected=lib?.id;
  const choice=select('知识库',all.map(l=>[l.id,l.name]));
  choice.value=selected||'';
  choice.hidden=!all.length;
  choice.onchange=()=>{selected=choice.value;documentId=null;status.textContent='';renderManager();};
  const packInput=input('导入知识库包','file');
  packInput.hidden=true;packInput.accept='.json';
  packInput.onchange=action(async()=>{
   const file=packInput.files[0];
   if(!file)return;
   if(file.size>10_000_000)throw Error('知识库包超过 10 MB。');
   const data=K.restorePack(JSON.parse(await file.text()));
   addLibrary(data.name,data.files);
   status.textContent='知识库已导入。';
  });
  const create=input('新知识库名称');
  create.placeholder='新知识库名称';
  toolbar.append(choice,create,button('创建',action(()=>{
   if(!create.value.trim())throw Error('请输入知识库名称。');
   addLibrary(create.value.trim().slice(0,100));
  })),button('导入知识库包',()=>packInput.click()),packInput);
  body.append(toolbar);
  if(!lib)return;
  const rename=input('知识库名称');
  rename.value=lib.name;
  const files=input('导入资料','file');
  files.hidden=true;files.multiple=true;files.accept='.txt,.md,.csv,.docx,.xlsx,.pdf';
  files.onchange=action(()=>readImports(Array.from(files.files),lib.id));
  const controls=node('div',undefined,'knowledge-row');
  controls.append(rename,button('保存名称',action(()=>{
   if(!rename.value.trim())throw Error('请输入知识库名称。');
   updateLibrary({...lib,name:rename.value.trim().slice(0,100)});
  })),button('导入资料',()=>files.click()),files,button('导出知识库包',()=>download(lib.name,K.pack(lib))),
   button('删除知识库',action(()=>{
    if(confirm('删除「'+lib.name+'」？项目中的历史引用将保留。'))commit(all.filter(l=>l.id!==lib.id));
   })));
  body.append(controls);
  const file=lib.files.find(d=>d.key===documentId)||lib.files[0];
  if(!file)return;
  documentId=file.key;
  const picker=select('原始资料',lib.files.map(d=>[d.key,d.source+' · '+d.blocks.length+' 块']));
  picker.value=documentId;
  picker.onchange=()=>{documentId=picker.value;renderManager();};
  body.append(picker);
  renderDocument(lib,file);
 }
 function association(host,p){
  host.replaceChildren();
  const all=libraries();
  host.hidden=!all.length;
  if(!all.length)return;
  const list=details('关联知识库');
  for(const l of all){
   const checked=p.knowledgeIds?.includes(l.id);
   list.append(checkbox(l.name,checked,on=>{
    const ids=new Set(p.knowledgeIds||[]);
    if(on)ids.add(l.id);else ids.delete(l.id);
    p.knowledgeIds=[...ids];
    if(p===project()){
     persist();
     renderPanel();
    }
   }));
  }
  host.append(list);
 }
 function refs(p){return Array.isArray(p.knowledgeRefs)?p.knowledgeRefs:[];}
 function lookup(p,query){
  const ids=libraries().filter(l=>p.knowledgeIds?.includes(l.id)).map(l=>l.id).sort();
  if(!ids.length)return [];
  const {chunks,indexes}=build();
  const indexKey=JSON.stringify(ids);
  if(!indexes.has(indexKey))indexes.set(indexKey,K.index([...chunks.values()].filter(c=>ids.includes(c.libraryId))));
  return K.search(query,indexes.get(indexKey));
 }
 function targetChanged(ref,entries){
  const target=entries.find(t=>t.id===ref.targetId);
  return !target||target.source!==ref.targetSource;
 }
 const signature=entries=>JSON.stringify(entries.map(({id,source,translation})=>[id,source,translation]));
 function renderPanel(){
  const p=project(),allRefs=refs(p);
  const available=libraries();
  const linked=available.filter(l=>p.knowledgeIds?.includes(l.id));
  const visible=available.length||allRefs.length;
  const summary=view.querySelector('summary');
  const label=linked.length?'知识库证据 · '+linked.length+' 个知识库':'知识库证据';
  if(summary.textContent!==label)summary.textContent=label;
  view.hidden=!visible;
  if(!visible){view.open=false;return;}
  if(scope!==p.id){scope=p.id;targetId=null;manualQuery=null;queryDraft='';browse='related';view.open=false;}
  if(!view.open)return;
  const entries=targets();
  if(defaultTargetId!==entries[0]?.id){defaultTargetId=entries[0]?.id;targetId=defaultTargetId;}
  const target=entries.find(t=>t.id===targetId)||entries[0]||{id:p.id,label:'当前项目',source:''};
  if(targetId!==target.id)targetId=target.id;
  targetSignature=signature(entries);
  const content=document.getElementById('knowledgeEvidenceBody');
  content.replaceChildren();
  if(!linked.length&&!allRefs.length){
   content.append(button('关联知识库',openAssociation));
   return;
  }
  const bar=node('div',undefined,'knowledge-row');
  if(entries.length>1){
   const choice=select('引用位置',entries.map(t=>[t.id,t.label]));
   choice.value=target.id;
   choice.onchange=()=>{targetId=choice.value;manualQuery=null;queryDraft='';renderPanel();};
   bar.append(choice);
  }
  const query=input('证据查询');
  query.type='search';query.placeholder='搜索术语、事实或出处';
  query.value=queryDraft;
  query.oninput=()=>{queryDraft=query.value;};
  const submit=()=>{manualQuery=queryDraft.trim();renderPanel();content.querySelector('input[type=search]')?.focus({preventScroll:true});};
  query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit();}};
  bar.append(query,button('检索',submit));
  content.append(bar);
  const tabs=node('div',undefined,'knowledge-row knowledge-tabs');
  for(const [value,title] of [['related','相关证据'],['all','全部现行'],['used','已采用']]){
   const tab=button(title,()=>{browse=value;manualQuery=null;queryDraft='';renderPanel();content.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});});
   tab.setAttribute('aria-pressed',String(browse===value));
   tabs.append(tab);
  }
  content.append(tabs);
  if(linked.length)content.append(checkbox('发送前核对 AI 参考资料',reviewRequests.has(p),on=>on?reviewRequests.add(p):reviewRequests.delete(p)));
  const recent=lastRequests.get(p);
  if(recent)content.append(details('上次发送的参考资料 · '+recent.length+' 条',...recent.map(row=>node('pre',row.source+' · '+row.locator+'\n'+row.excerpt))));
  const needle=manualQuery?.normalize('NFKC').toLowerCase();
  const match=c=>!needle||[c.text,c.source,c.locator,c.label,c.id].join(' ').normalize('NFKC').toLowerCase().includes(needle);
  const activeRefs=allRefs.filter(r=>r.targetId===target.id);
  const allCurrent=browse==='all'?[...build().chunks.values()].filter(c=>c.status==='current'&&linked.some(l=>l.id===c.libraryId)&&match(c)):null;
  const results=browse==='related'?lookup(p,manualQuery??target.source):[];

  function card(c,ref){
   const now=build().chunks.get(K.key(c));
   const outdated=ref&&(K.stale(ref,now)||targetChanged(ref,entries));
   const article=node('article',undefined,'knowledge-result');
   article.append(node('strong',c.label||c.source),node('small',c.source+' · '+c.locator+(outdated?' · 需重新核查':''),'muted'),node('pre',c.text),button('查看原处',()=>openOriginal(c)));
   article.append(button(ref?'取消引用':'采用引用',()=>{
    const next=ref?allRefs.filter(x=>x!==ref):[...allRefs,{...c,targetId:target.id,targetSource:target.source,stage:stage(),adoptedAt:new Date().toISOString()}];
    try{
     store({...state(),projects:state().projects.map(x=>x===p?{...p,knowledgeRefs:next}:x)});
     p.knowledgeRefs=next;
     persist();renderPanel();
    }catch(error){toast(error.message);}
   }));
   return article;
  }
  if(browse==='used'){
   const used=activeRefs.filter(match);
   for(const ref of used)content.append(card(ref,ref));
   if(!used.length)content.append(node('p','当前引用位置没有符合条件的已采用证据。','muted'));
  }else{
   const found=allCurrent||results.map(hit=>hit.chunk);
   const list=node('div');
   let shown=0;
   function showPage(){
    list.querySelector('.knowledge-more')?.remove();
    for(const c of found.slice(shown,shown+20)){
     const adopted=activeRefs.find(r=>K.key(r)===K.key(c)&&!K.stale(r,c)&&!targetChanged(r,entries));
     list.append(card(c,adopted));
    }
    shown+=20;
    if(shown<found.length){const more=button('显示更多',showPage);more.classList.add('knowledge-more');list.append(more);}
   }
   if(found.length){showPage();content.append(list);}
   else content.append(node('p',browse==='related'?'没有匹配的现行知识块，可查看全部现行资料。':'没有符合条件的现行知识块。','muted'));
  }
  if(allRefs.length){
   const archived=allRefs.filter(r=>!entries.some(t=>t.id===r.targetId));
   if(archived.length){
    const history=details('历史位置引用（需重新核查）');
    for(const ref of archived)history.append(card(ref,ref));
    content.append(history);
   }
   if(stage()==='final'||p.videoMode){
    const chosen=new Set(allRefs);
    const opts=details('证据与出处导出');
    allRefs.forEach(r=>opts.append(checkbox(r.source+' · '+r.locator,true,on=>on?chosen.add(r):chosen.delete(r))));
    opts.append(button('导出所选证据',()=>{
     if(!chosen.size)return toast('请至少选择一条引用。');
     download(p.title+'-证据与出处',{schema:'transhelper.evidence/1',project:p.title,references:[...chosen].map(r=>({
      ...r,target:entries.find(t=>t.id===r.targetId)?.translation||'',
      needsReview:K.stale(r,build().chunks.get(K.key(r)))||targetChanged(r,entries)
     }))});
    }));
    content.append(opts);
   }
  }
  if(stage()==='final'||p.videoMode){
   content.append(button('导出双语核对稿',()=>{
    const items=auditTargets().slice().sort((a,b)=>(a.order??0)-(b.order??0));
    if(!items.length)return toast('当前项目没有可导出的原文或译文。');
    const auditRefs=allRefs.map(r=>({...r,needsReview:K.stale(r,build().chunks.get(K.key(r)))||targetChanged(r,items)}));
    download(p.title+'-双语核对稿',K.auditHTML(p.title,items,auditRefs),'html');
   }));
  }
 }
 document.getElementById('openKnowledge').onclick=()=>{
  if(busy)return;
  status.textContent='';
  renderManager();
  dialog.showModal();
 };
 view.ontoggle=()=>{if(view.open)renderPanel();};
 function chooseRequest(messages,candidates,model){
  const selected=new Set(K.prepareRequest(messages,candidates,model).rows.map(row=>row.id));
  const modal=node('dialog',undefined,'dialog knowledge-dialog knowledge-request');
  const heading=node('h2','本次 AI 参考资料');
  heading.id='knowledgeRequestHeading';
  modal.setAttribute('aria-labelledby',heading.id);
  const body=node('div',undefined,'modal-body');
  const meta=node('p',undefined,'muted');
  meta.setAttribute('role','status');
  const preview=details('查看实际发送的参考摘录');
  const excerpt=node('pre');
  preview.append(excerpt);
  const actions=node('div',undefined,'knowledge-row');
  let plan;
  function update(){
   plan=K.prepareRequest(messages,candidates.filter(c=>selected.has(K.key(c))),model);
   meta.textContent=plan.rows.length+' 条参考资料将发送'+(selected.size>plan.rows.length?'，超出请求长度的资料已省略。':'。');
   excerpt.textContent=plan.rows.map(row=>row.source+' · '+row.locator+'\n'+row.excerpt).join('\n\n')||'本次不附带参考资料。';
  }
  body.append(heading);
  for(const c of candidates){
   const key=K.key(c);
   body.append(checkbox(c.source+' · '+c.locator,selected.has(key),on=>{
    if(on)selected.add(key);else selected.delete(key);
    update();
   }));
  }
  return new Promise(resolve=>{
   let confirmed=false;
   actions.append(button('取消请求',()=>modal.close()),button('发送请求',()=>{confirmed=true;modal.close();}));
   body.append(meta,preview,actions);modal.append(body);
   modal.onclose=()=>{modal.remove();resolve(confirmed?plan:null);};
   document.body.append(modal);update();modal.showModal();
   document.dispatchEvent(new Event('th-knowledge-request-review'));
  });
 }
 async function prepare(messages,p,entries,model,parallel=[]){
  const query=[...entries.map(t=>t.source),...messages.filter(m=>m.role==='user').slice(-1).map(m=>m.content)].join('\n');
  const eligible=refs(p).filter(r=>p.knowledgeIds?.includes(r.libraryId)&&!targetChanged(r,entries)&&!K.stale(r,build().chunks.get(K.key(r))));
  const evidence=new Map();
  for(const r of [...parallel,...eligible,...lookup(p,query).map(x=>x.chunk)])if(!evidence.has(K.key(r)))evidence.set(K.key(r),r);
  const candidates=[...evidence.values()];
  return candidates.length&&reviewRequests.has(p)?chooseRequest(messages,candidates,model):K.prepareRequest(messages,candidates,model);
 }
 return {association,renderPanel,prepare,
  recordRequest(p,rows){lastRequests.set(p,rows);if(project()===p&&view.open&&!view.contains(document.activeElement))renderPanel();},
  refreshTargets(){if(!view.contains(document.activeElement)&&targetSignature!==signature(targets()))renderPanel();}
 };
};
})(window);
