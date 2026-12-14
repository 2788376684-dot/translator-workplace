/* Validate automated decisions before they enter native sentence review. */
(function(root){
'use strict';
const text=value=>String(value??'').trim();

// Old task snapshots are still accessible from the shared activity panel.
const issues=item=>item.units?item.units.flatMap(unit=>unit.issues):item.issues||[];
const translation=item=>item.units?item.units.map(unit=>text(unit.translation)).join(item.separator??' '):text(item.translation);

function workspaceDecisions(payload,expected){
 const entries=payload?.decisions;
 if(!Array.isArray(entries)||entries.length!==expected.length)throw Error('Agent 决策句数不一致，可继续任务重试。');
 const decisions=new Map();
 for(const entry of entries){
  if(!expected.includes(entry?.index)||decisions.has(entry.index)||!['accept','keep','custom','ask'].includes(entry.action)||
     (entry.action==='custom'&&(typeof entry.translation!=='string'||!text(entry.translation)||text(entry.translation).length>2500))||
     (entry.action==='ask'&&(typeof entry.question!=='string'||!text(entry.question)))||
     !Array.isArray(entry.issues)||entry.issues.length>8||entry.issues.some(issue=>!['low','medium','high'].includes(issue?.level)||typeof issue.question!=='string'||!text(issue.question)))
   throw Error('Agent 决策的编号、操作或疑问等级有误，可继续任务重试。');
  const issues=entry.issues.map(issue=>({level:issue.level,question:text(issue.question).slice(0,600)}));
  const question=text(entry.question).slice(0,600);
  if(entry.action==='ask'&&!issues.length)issues.push({level:'medium',question});
  const evidenceIds=Array.isArray(entry.evidenceIds)?entry.evidenceIds.filter(id=>typeof id==='string').slice(0,12):[];
  decisions.set(entry.index,{action:entry.action,translation:text(entry.translation),question,reason:typeof entry.reason==='string'&&!/^(无|无需修改|保留初译|更自然|同上|简短依据|null|none|n\/a|[-—]+)[。.!]*$/i.test(text(entry.reason))?text(entry.reason).slice(0,600):'',issues,evidenceIds});
 }
 return decisions;
}
const api={issues,translation,workspaceDecisions};
if(typeof module==='object')module.exports=api;
else root.TWAgentEngine=api;
})(globalThis);
