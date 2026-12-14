'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const read=n=>require('fs').readFileSync(require('path').join(__dirname,'..',n),'utf8');
const core=read('atelier-core.html'),side=core.match(/<aside class="sidebar">([\s\S]*?)<\/aside>/)[1];
test('sidebar tools and cloud link exist once in initial markup',()=>{
 for(const id of ['openSettings','importBackup','openKnowledge','quickOCR','workspaceCloud','backupProject']){
  assert.ok(side.includes('id="'+id+'"'));
  assert.equal(core.split('id="'+id+'"').length,2);
 }
});
test('project and AI controls are in the header from first paint',()=>{
 const head=core.match(/<header class="studio-head">([\s\S]*?)<\/header>/)[1];
 for(const id of ['projectSelect','newProject','modeTop','workflowModeSwitch','saveIndicator']){
  assert.ok(head.includes('id="'+id+'"'));
  assert.ok(!side.includes('id="'+id+'"'));
 }
});
test('Agent log has its own grid column and locked draft uses natural-height text',()=>{
 const css=read('studio.css');
 assert.doesNotMatch(css,/float:right|studio-arrive/);
 assert.match(css,/grid-area:3\/2/);
 assert.match(core,/class="readbox locked-draft"/);
 assert.match(core,/<textarea id="draftEditor"/);
});
