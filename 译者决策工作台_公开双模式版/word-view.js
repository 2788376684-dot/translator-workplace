(()=>{
 const esc=s=>String(s).replace(/[\x00-\x08\x0b-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const model=(s,text)=>s.typography?.text===text&&s.typography.runs.map(r=>r.ref?'':r.t).join('')===text?structuredClone(s.typography):{text,runs:[{t:text}]};
 const pt=r=>Math.min(72,Math.max(6,Number(r.size)||12));
 const align=m=>['left','center','right'].includes(m.align)?m.align:'left';
 function xml(p,bodyOnly=false){
  function para(m){
   return '<w:p><w:pPr><w:spacing w:after="160" w:line="360" w:lineRule="auto"/>'+(m.quote?'<w:ind w:left="720" w:right="720"/>':'')+'<w:jc w:val="'+align(m)+'"/></w:pPr>'+m.runs.map(r=>
   '<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="SimSun"/>'+(r.b?'<w:b/>':'')+(r.i?'<w:i/>':'')+'<w:sz w:val="'+Math.round(pt(r)*2)+'"/>'+(r.u?'<w:u w:val="single"/>':'')+(r.ref?'<w:vertAlign w:val="superscript"/>':'')+'</w:rPr><w:t xml:space="preserve">'+esc(r.t).replace(/\r?\n/g,'</w:t><w:br/><w:t xml:space="preserve">')+'</w:t></w:r>').join('')+'</w:p>';
  }
  const rows=p.segments.map(s=>model(s,s.final||'[待完成]'));
  if(bodyOnly)return rows.map(para).join('')+notes(rows).map(t=>para({runs:[{t,size:10}]})).join('');
  return para({align:'center',runs:[{t:p.title,b:true,size:16}]})+rows.map(para).join('')+notes(rows).map(t=>para({runs:[{t,size:10}]})).join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:bottom="1440" w:left="1440" w:right="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>';
 }
 const notes=rows=>rows.flatMap(m=>m.runs.filter(r=>r.ref).map(r=>r.t+' '+r.ref));
 function open({p,step,persist,exportFile,finalIsConfirmed,draw,unresolvedHigh}){
  const rows=p.segments.map(s=>model(s,(step==='draft'?s.draft||s.draftInput:step==='revision'?s.revision||s.revInput:s.final||s.revision)||''));
  const d=document.createElement('dialog');
  d.id='wordSheet';d.innerHTML='<header><strong>Word 预览 · '+({draft:'初稿',revision:'二稿',final:'终稿'})[step]+'</strong><button id="exitWord">返回工作台</button></header><nav></nav><small>选中文字设置格式，未选中时应用于当前段落。正文请在工作台修改，文字一致时沿用排版。</small><section><article></article></section>';
  document.body.append(d);
  let edited=false;
  const paper=d.querySelector('article'),bar=d.querySelector('nav'),hint=d.querySelector('small'),undo=[];
  const length=m=>m.runs.reduce((n,r)=>n+r.t.length,0);let selected=[[0,0,length(rows[0])]],current=0;
  function paint(){
   paper.replaceChildren();
   const title=document.createElement('div');title.textContent=p.title;title.style.cssText='font:bold 16pt "Times New Roman",SimSun,serif;text-align:center;margin-bottom:8pt';paper.append(title);
   rows.forEach((m,index)=>{
    const el=document.createElement('div');el.dataset.row=index;el.style.textAlign=align(m);el.style.marginInline=m.quote?'36pt':'0';
    el.onpointerdown=()=>{current=index;selected=[[index,0,length(m)]]};
    for(const r of m.runs){
     const span=document.createElement('span');
     span.style.cssText='font-size:'+pt(r)+'pt;font-weight:'+(r.b?'bold':'normal')+';font-style:'+(r.i?'italic':'normal')+';text-decoration:'+(r.u?'underline':'none')+';vertical-align:'+(r.ref?'super':'baseline');
     span.textContent=r.t;el.append(span);
    }
    paper.append(el);
   });
   for(const t of notes(rows)){const note=document.createElement('div');note.style.fontSize='10pt';note.textContent=t;paper.append(note)}
  }
  function remember(){
   const sel=getSelection();if(!sel.rangeCount||sel.isCollapsed)return;
   const range=sel.getRangeAt(0);if(!paper.contains(range.commonAncestorContainer))return;
   const list=[];
   paper.querySelectorAll('[data-row]').forEach((el,i)=>{
    if(!range.intersectsNode(el))return;
    function offset(node,n,fallback){if(!el.contains(node))return fallback;const r=document.createRange();r.selectNodeContents(el);r.setEnd(node,n);return r.toString().length}
    const a=offset(range.startContainer,range.startOffset,0),b=offset(range.endContainer,range.endOffset,rows[i].runs.map(r=>r.t).join('').length);
    if(b>a)list.push([i,a,b]);
   });
   if(list.length)selected=list;
  }
  function save(){
   rows.forEach((m,i)=>{if(m.text)p.segments[i].typography=m});persist();paint();
  }
  function apply(key,val){
   remember();
   if(key==='ref'){val=prompt('填写引用来源，将按编号列于文末')?.trim();if(!val)return}
   undo.push(structuredClone(rows));if(undo.length>30)undo.shift();
   let flag;
   for(const [i,a,b] of selected){
    const m=rows[i];if(key==='quote'){m.quote=!m.quote;continue}if(key==='align'){m.align=val;continue}
    let pos=0;
    m.runs=m.runs.flatMap(r=>{
     const start=pos;pos+=r.t.length;if(pos<=a||start>=b||r.ref)return [r];
     const x=Math.max(0,a-start),y=Math.min(r.t.length,b-start),mid={...r,t:r.t.slice(x,y)};
     const out=[{...r,t:r.t.slice(0,x)},mid];
     if(key==='ref'&&pos>=b&&i===selected.at(-1)[0]){
      const mark='['+(notes(rows).length+1)+']';out.push({t:mark,ref:val,size:9});
     }else if(key==='size')mid.size=pt({size:val>2?val:pt(r)+val});
     else if(key!=='ref')mid[key]=(flag??=!r[key]);
     out.push({...r,t:r.t.slice(y)});return out.filter(v=>v.t);
    });
   }
   save();
  }
  function button(label,fn){const btn=document.createElement('button');btn.textContent=label;btn.onmousedown=e=>e.preventDefault();btn.onclick=fn;bar.append(btn)}
  for(const [name,key] of [['粗体','b'],['斜体','i'],['下划线','u'],['引用段落','quote'],['插入引用','ref']])button(name,()=>apply(key));
  const size=document.createElement('select');size.add(new Option('字号',''));for(const n of [8,9,10,10.5,11,12,14,16,18,20,22,24,28,32,36,48,72])size.add(new Option(n+' pt',n));size.onchange=()=>{if(size.value)apply('size',+size.value);size.value=''};bar.append(size);
  button('A−',()=>apply('size',-1));button('A＋',()=>apply('size',1));
  for(const [name,v] of [['左对齐','left'],['居中','center'],['右对齐','right']])button(name,()=>apply('align',v));
  button('撤销',()=>{if(undo.length){rows.splice(0,rows.length,...undo.pop());save()}});
  if(step==='final'){
   hint.textContent='选中文字或点击段落设置格式。已锁定的终稿需在工作台解锁后才能修改正文。';
   button('编辑本段',()=>{
    const s=p.segments[current],m=rows[current];
    if(finalIsConfirmed(s)||!s.revision&&!s.legacy){hint.textContent='请在工作台解锁终稿或先完成二稿。';return}
    const editor=document.createElement('dialog');editor.id='editWordText';editor.innerHTML='<textarea></textarea><button>取消</button><button>保存正文</button>';
    d.append(editor);const field=editor.querySelector('textarea');field.value=m.text;
    editor.firstElementChild.nextElementSibling.onclick=()=>editor.close();
    editor.lastElementChild.onclick=()=>{
     const t=field.value.trim();if(!t||t===m.text)return editor.close();
     if(m.runs.some(r=>r.ref)&&!confirm('改动本段正文将清除本段引用，继续？'))return;
     let a=0,end=0;
     while(a<t.length&&t[a]===m.text[a])a++;
     while(end<Math.min(t.length,m.text.length)-a&&t.at(-end-1)===m.text.at(-end-1))end++;
     let pos=0;const before=[],after=[];let style={};
     for(const r of m.runs){
      if(r.ref)continue;
      if(pos<a)before.push({...r,t:r.t.slice(0,a-pos)});
      if(pos<=a)style=r;
      if(pos+r.t.length>m.text.length-end)after.push({...r,t:r.t.slice(Math.max(0,m.text.length-end-pos))});
      pos+=r.t.length;
     }
     m.runs=[...before,{...style,t:t.slice(a,t.length-end)},...after].filter(r=>r.t);m.text=s.final=t;s.finalConfirmed=false;s.qa=null;edited=true;
     undo.length=0;selected=[[current,0,t.length]];save();editor.close();hint.textContent='正文已保存。请返回工作台确认终稿后导出。';
    };
    editor.onclose=()=>editor.remove();editor.showModal();
   });
  }
  if(step==='final')button('导出 DOCX',()=>{if(p.segments.some(unresolvedHigh)){hint.textContent='请先处理高风险疑问。';return}if(!p.segments.every(finalIsConfirmed)){hint.textContent='请先返回工作台确认全部终稿。';return}exportFile('docx')});
  d.querySelector('button').onclick=()=>d.close();d.onclose=()=>{document.removeEventListener('selectionchange',remember);d.remove();if(edited)draw()};
  document.addEventListener('selectionchange',remember);paint();d.showModal();
 }
 window.WordView={open,xml};
})();
