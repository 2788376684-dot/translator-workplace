/* Agent activity lives alongside the standard translation stages. */
(function(root){
'use strict';
function detailsHtml(item,E){
 const label={low:'低',medium:'中',high:'高'};
 const lines=[
  [item.context?'原文上下文':'原句',item.original],['初译',item.initial],
  ['AI 审校建议',item.suggestion],['建议依据',item.reviewReason],['最后采用的译法',item.applied],
  ['追问前的判断',item.initialReason],['追问',item.followUp?.question],['核查结果',item.followUp?.answer],
  ['最终决策理由',item.reason||'模型未返回额外说明。']
 ];
 return `<div class="agent-log-detail"><dl>${lines.filter(([,value])=>value).map(([title,value])=>`<dt>${E(title)}</dt><dd>${E(value)}</dd>`).join('')}</dl>
  ${item.deferred?'<p>因存在高风险疑问，本句保留初译，交由终稿阶段人工处理。</p>':''}
  ${item.issues?.length?`<ul>${item.issues.map(issue=>`<li>${label[issue.level]}风险 · ${E(issue.question)}</li>`).join('')}</ul>`:''}
  ${item.sources?.length?`<details><summary>本次决策送审的参考摘录（${item.sources.length}）</summary>
    ${item.sources.map(row=>{
     const url=root.TWTranslationPrep.safeLink(row.url);
     return `<p><strong>${E(row.source)} · ${E(row.locator)}${row.cited?' · 模型标注引用':''}</strong>
      ${url?`<a href="${E(url)}" target="_blank" rel="noopener noreferrer">打开出处</a>`:''}</p><p>${E(row.excerpt)}</p>`;
    }).join('')}
  </details>`:''}</div>`;
}

function renderLog(host,project,active,E){
 const job=project.agentWork;
 const legacy=project.agentRuns||[];
 host.hidden=(!job&&!legacy.length)||project.kind!=='text'||!!project.videoMode||!!project.localization;
 if(host.hidden)return;
 const focused=host.ownerDocument.activeElement?.parentElement===host;
 const scroll=host.querySelector('ol')?.scrollTop||0;
 const opened=host.dataset.project===project.id?new Set([...host.querySelectorAll('[data-agent-log][open]')].map(row=>row.dataset.agentLog)):new Set();
 host.dataset.project=project.id;
 const state=active?'执行中':({running:'已中断，可继续',paused:'已暂停',failed:'待重试',complete:'已移交终稿',stale:'项目阶段已重开'})[job?.state];
 const oldRuns=legacy.length?`<details><summary>旧版 Agent 任务（${legacy.length}）</summary>
  ${legacy.map(run=>`<details><summary>${E(run.startedAt)} · ${run.items?.length||0} 段</summary>
   ${(run.items||[]).map(item=>`<div class="agent-finding"><p>${E(item.source)}</p><p>${E(root.TWAgentEngine.translation(item)||item.draft)}</p>
    ${root.TWAgentEngine.issues(item).map(issue=>`<p>${E(issue.question)} ${E(issue.resolution)}</p>`).join('')}</div>`).join('')}</details>`).join('')}</details>`:'';
 const segments=(project.segments||[]).filter(s=>s.source?.trim());
 const decisions=segments.flatMap(s=>s.reviewDecisions||[]);
 const checked=decisions.filter(r=>r.agentDecision);
 const openRisks=checked.flatMap(r=>r.agentDecision.issues||[]).filter(i=>i.level==='high'&&!i.resolution);
 const finished=segments.filter(s=>s.revision||s.final).length;
 const progress=job&&segments.length?`<div class="studio-progress">
  <span>二稿进度　${finished} / ${segments.length} 段</span>
  <progress aria-label="二稿完成段落" value="${finished}" max="${segments.length}"></progress>
  <span>Agent 已决策 ${checked.length} 句</span>
  ${openRisks.length?`<small>待核实的高风险问题　${openRisks.length} 项</small>`:''}
 </div>`:'';
 host.innerHTML=`<summary><span class="log-switch"></span>Agent 日志${state?' · '+state:''}</summary>
  ${progress}${job?.log?.length?`<ol>${job.log.slice().reverse().map((entry,index)=>{
   const key=String(job.log.length-index-1);
   const heading=`<time datetime="${E(entry.at)}">${E(new Date(entry.at).toLocaleTimeString('zh-CN',{hour12:false}))}</time><span>${E(entry.message)}</span>`;
   return entry.details?`<li class="agent-log-entry"><details data-agent-log="${key}"${opened.has(key)?' open':''}><summary>${heading}<span class="log-detail-switch"></span></summary>${detailsHtml(entry.details,E)}</details></li>`:`<li>${heading}</li>`;
  }).join('')}</ol>`:''}${oldRuns}`;
 const list=host.querySelector('ol');
 if(list&&scroll)list.scrollTop=scroll;
 if(focused)host.querySelector('summary')?.focus({preventScroll:true});
}
root.TWAgentWorkspace={renderLog};
})(window);
