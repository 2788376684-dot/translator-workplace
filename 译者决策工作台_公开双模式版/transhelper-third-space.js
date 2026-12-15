(() => {
 'use strict';
 const canvas=document.getElementById('translationLight');
 const toggle=document.getElementById('studioMotion');
 const ctx=canvas.getContext('2d');
 if(!ctx||typeof ResizeObserver!=='function')return;

 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const tau=Math.PI*2;
 const duration=14000;
 let width=0,height=0,palette,frame=0,elapsed=0,previous=0,lastDraw=0,paused=false,onScreen=true;

 function colorRamp(stops){
  const gradient=ctx.createLinearGradient(0,0,width,0);
  stops.forEach(([offset,color])=>gradient.addColorStop(offset,color));
  return gradient;
 }
 function resize(){
  const bounds=canvas.getBoundingClientRect();
  width=Math.round(bounds.width);
  height=Math.round(bounds.height);
  if(!width||!height)return;
  const density=Math.min(devicePixelRatio||1,1.5,Math.sqrt(2600000/(width*height)));
  canvas.width=Math.round(width*density);
  canvas.height=Math.round(height*density);
  ctx.setTransform(density,0,0,density,0,0);
  palette=[
   colorRamp([[0,'#3f8fb000'],[.17,'#5599be'],[.47,'#a6f8e7'],[.59,'#e8fff1'],[.79,'#e4ae73'],[1,'#c7874500']]),
   colorRamp([[0,'#637fa700'],[.21,'#729ac5'],[.48,'#cdfaf7'],[.60,'#d5e6b5'],[.82,'#c8935d'],[1,'#b9765100']])
  ];
  draw();
 }
 // Two filaments converge at the waist; their shared interference changes the outgoing line.
 function trace(strand,phase,family){
  ctx.beginPath();
  for(let i=0;i<=72;i++){
   const u=i/72;
   const waist=Math.exp(-Math.pow((u-.52)*4.4,2));
   const envelope=Math.sin(Math.PI*u);
   const turn=tau*(u*.96+strand*.15)+phase;
   const core=.54+(family?-1:1)*.16*Math.cos(Math.PI*u);
   const ripple=Math.sin(turn)*(.25+.75*waist);
   const band=strand*(.38-.23*waist);
   const x=u*width+Math.cos(turn)*width*.075*waist;
   const y=height*(core+envelope*(band+ripple*.16+Math.sin(turn*2-phase)*.047*waist));
   if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
 }
 function draw(){
  if(!palette)return;
  ctx.clearRect(0,0,width,height);
  ctx.globalCompositeOperation='lighter';
  const phase=tau*elapsed/duration;
  for(let family=0;family<2;family++){
   const direction=family?-1:1;
   ctx.strokeStyle=palette[family];
   for(let i=0;i<25;i++){
    const strand=(i-12)/12;
    trace(strand,phase*direction+family*1.5,family);
    ctx.globalAlpha=.040+.067*(1-Math.abs(strand));
    ctx.lineWidth=7;
    ctx.stroke();
    ctx.globalAlpha=.24+.20*(1-Math.abs(strand));
    ctx.lineWidth=.66;
    ctx.stroke();
   }
  }
  ctx.globalAlpha=1;
  ctx.globalCompositeOperation='source-over';
 }
 function tick(now){
  if(previous)elapsed=(elapsed+Math.min(now-previous,100))%duration;
  previous=now;
  if(now-lastDraw>=30){draw();lastDraw=now;}
  frame=requestAnimationFrame(tick);
 }
 function sync(){
  const playing=!motion.matches&&!paused&&onScreen&&!document.hidden;
  toggle.hidden=motion.matches;
  toggle.textContent=paused?'播放光影':'暂停光影';
  if(playing&&!frame)frame=requestAnimationFrame(tick);
  if(!playing&&frame){cancelAnimationFrame(frame);frame=0;previous=0;}
 }
 toggle.onclick=()=>{paused=!paused;document.body.classList.toggle('still',paused);sync();};
 motion.addEventListener('change',sync);
 document.addEventListener('visibilitychange',sync);
 if(typeof IntersectionObserver==='function')new IntersectionObserver(([entry])=>{
  onScreen=entry.isIntersecting;
  sync();
 }).observe(canvas);
 new ResizeObserver(resize).observe(canvas);
 sync();
})();
