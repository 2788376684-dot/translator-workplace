/* Agent activity lives alongside the standard translation stages. */
(function(root){
'use strict';
function renderLog(host,project,active,E){
 const job=project.agentWork;
 const legacy=project.agentRuns||[];
 host.hidden=(!job&&!legacy.length)||project.kind!=='text'||!!project.videoMode||!!project.localization;
 if(host.hidden)return;
 const focused=host.ownerDocument.activeElement?.parentElement===host;
 const scroll=host.querySelector('ol')?.scrollTop||0;
 const state=active?'执行中':({running:'已中断，可继续',paused:'已暂停',failed:'待重试',complete:'已移交终稿',stale:'项目阶段已重开'})[job?.state];
 const oldRuns=legacy.length?`<details><summary>旧版 Agent 任务（${legacy.length}）</summary>
  ${legacy.map(run=>`<details><summary>${E(run.startedAt)} · ${run.items?.length||0} 段</summary>
   ${(run.items||[]).map(item=>`<div class="agent-finding"><p>${E(item.source)}</p><p>${E(root.TWAgentEngine.translation(item)||item.draft)}</p>
    ${root.TWAgentEngine.issues(item).map(issue=>`<p>${E(issue.question)} ${E(issue.resolution)}</p>`).join('')}</div>`).join('')}</details>`).join('')}</details>`:'';
 host.innerHTML=`<summary>Agent 日志${state?' · '+state:''}</summary>
  ${job?.log?.length?`<ol>${job.log.slice().reverse().map(entry=>`<li><time datetime="${E(entry.at)}">${E(new Date(entry.at).toLocaleTimeString('zh-CN',{hour12:false}))}</time><span>${E(entry.message)}</span></li>`).join('')}</ol>`:''}${oldRuns}`;
 const list=host.querySelector('ol');
 if(list&&scroll)list.scrollTop=scroll;
 if(focused)host.querySelector('summary')?.focus({preventScroll:true});
}
root.TWAgentWorkspace={renderLog};
})(window);
