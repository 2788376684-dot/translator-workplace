'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const read=n=>require('fs').readFileSync(require('path').join(__dirname,'..',n),'utf8');
const core=read('atelier-core.html'),head=core.match(/<header class="studio-head">([\s\S]*?)<\/header>/)[1];
test('entry points open the native studio without installing a second navigation',()=>{
 for(const f of ['atelier.html','index.html']){
  const html=read(f);
  assert.doesNotMatch(html,/transhelper-(navigation-swap|sidebar-context)/);
  assert.match(html,/app\.src='\/atelier-core\.html'/);
  assert.ok(html.indexOf('--studio-ready')>0&&html.indexOf('--studio-ready')<html.indexOf("app.style.visibility='visible'"));
 }
});
test('stage navigation is complete before scripts run',()=>{
 assert.deepEqual([...head.matchAll(/data-step="(\w+)"/g)].map(m=>m[1]),['source','draft','revision','final']);
 assert.match(head,/id="specialWorkflow"/);
 assert.doesNotMatch(core,/<header class="topbar"/);
});
test('the stylesheet and studio initializer load before workspace boot',()=>{
 const html=core.slice(0,core.indexOf('</head>'));
 assert.match(html,/rel="stylesheet" href="\/studio\.css/);
 assert.match(html,/<script defer src="\/studio\.js/);
 assert.match(read('studio.css'),/--studio-ready:1/);
});
test('studio keeps native controls mounted and does not write project state',()=>{
 const js=read('studio.js');
 assert.doesNotThrow(()=>new Function(js));
 assert.doesNotMatch(js,/localStorage|sessionStorage|persist\(|paramDbPut\(|append\(flow|append\(project|side\.append/);
});
