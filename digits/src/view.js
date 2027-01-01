import { getLanguage } from '../../i18n/i18n.js';
import {sizes} from './model.js';
const isDarkCanvas=canvas=>typeof getComputedStyle==='function'&&getComputedStyle(canvas).getPropertyValue('--plot-paper').trim()!=='';
export const COLORS=['var(--chart-1,#da704b)','var(--chart-2,#64a4a0)','var(--chart-3,#9c89bf)','var(--chart-4,#b4a342)','var(--chart-5,#739cc0)','var(--chart-6,#c788a5)','var(--chart-7,#55955e)','var(--chart-8,#887465)'];
// The five built-in networks have a name in each language; names typed by the user stay as they are.
const PRESET_NAMES={Directa:'Direct',Compacta:'Compact',Equilibrada:'Balanced',Ancha:'Wide',Profunda:'Deep'};
export const typeName=t=>getLanguage()==='en'&&/^preset-\d$/.test(t.id)&&PRESET_NAMES[t.name]||t.name;
export const escapeHTML=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function drawPixels(canvas,pixels,cursor=null){const ctx=canvas.getContext('2d'),s=canvas.width/16;ctx.fillStyle='#142a29';ctx.fillRect(0,0,canvas.width,canvas.height);for(let i=0;i<256;i++){const v=pixels[i]/255;ctx.fillStyle=`rgb(${Math.round(20+v*217)},${Math.round(42+v*196)},${Math.round(41+v*180)})`;ctx.fillRect(i%16*s,Math.floor(i/16)*s,s,s);}ctx.strokeStyle='#8da89020';ctx.lineWidth=1;for(let i=0;i<=16;i++){ctx.beginPath();ctx.moveTo(i*s,0);ctx.lineTo(i*s,canvas.height);ctx.moveTo(0,i*s);ctx.lineTo(canvas.width,i*s);ctx.stroke();}if(cursor!==null){ctx.strokeStyle='#ff986f';ctx.lineWidth=2;ctx.strokeRect((cursor%16)*s+1,Math.floor(cursor/16)*s+1,s-2,s-2);}}
// Full mode keeps every neuron at a readable spacing in a pannable world.
export function networkLayout(network,{full=false,width=560,height=360}={}){
 const sz=sizes(network.topology),worldWidth=full?Math.max(900,(sz.length-1)*280+120):width,worldHeight=full?Math.max(...sz)*32+100:height;
 const nodes=sz.map((n,l)=>{
  const count=full?n:l===sz.length-1?10:Math.min(8,n);
  return Array.from({length:count},(_,i)=>({x:(full?60:34)+l*(worldWidth-(full?120:68))/(sz.length-1),y:full?60+i*32:48+i*(height-94)/Math.max(1,count-1),i:count===n?i:Math.floor(i*(n-1)/(count-1)),layer:l-1}));
 });
 return {sizes:sz,nodes,width:worldWidth,height:worldHeight};
}
export function drawNetwork(canvas,network,trace=null,selected={layer:0,neuron:0},dark=true,view={}){
 dark=dark||isDarkCanvas(canvas);
 const c=canvas.getContext('2d'),{sizes:sz,nodes}=networkLayout(network,{...view,width:canvas.width,height:canvas.height}),full=!!view.full,scale=view.scale??1,x=view.x??0,y=view.y??0;
 c.clearRect(0,0,canvas.width,canvas.height);c.save();c.translate(x,y);c.scale(scale,scale);
 const fg=dark?'#cedbc2':'#637a54',visible=n=>!full||(n.y*scale+y>-20&&n.y*scale+y<canvas.height+20);
 for(const highlighted of [false,true])for(let l=1;l<nodes.length;l++){
  const layer=network.layers[l-1];
  for(const a of nodes[l-1])for(const b of nodes[l]){
   const active=full&&b.layer===selected.layer&&b.i===selected.neuron;
   if(active!==highlighted)continue;
   // Skip edges wholly above or below the viewport, without dropping crossing edges.
   if(Math.min(a.y,b.y)*scale+y>canvas.height)continue;
   if(Math.max(a.y,b.y)*scale+y<0)continue;
   const v=layer.w[b.i*sz[l-1]+a.i],alpha=full?(active?.7:.07):Math.min(.65,(dark?.22:.08)+Math.abs(v)*.35);
   c.strokeStyle=v>=0?`rgba(154,192,129,${alpha})`:`rgba(230,139,105,${alpha})`;c.lineWidth=full?(active?1.5:.7)/Math.max(1,scale):dark?1.1:.8;
   c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
  }
 }
 for(let l=0;l<nodes.length;l++){
  c.fillStyle=fg;c.font='11px Consolas';c.textAlign='center';
  if(!full)c.fillText((l===0?(getLanguage()==='en'?'I':'E'):l===nodes.length-1?(getLanguage()==='en'?'O':'S'):`${getLanguage()==='en'?'H':'C'}${l}`)+` · ${sz[l]}`,nodes[l][0].x,full?Math.max(24,(24-y)/scale):19);
  for(const n of nodes[l]){
   if(!visible(n))continue;
   const a=trace?.a[l]?.[n.i]??0,active=n.layer===selected.layer&&n.i===selected.neuron;
   c.fillStyle=full?'#1c302c':`rgba(170,202,141,${Math.min(.85,.16+Math.abs(a)*.6)})`;c.beginPath();c.arc(n.x,n.y,l===0?7:9,0,Math.PI*2);c.fill();
   if(full){c.fillStyle=`rgba(170,202,141,${Math.min(.85,.16+Math.abs(a)*.6)})`;c.fill();}
   c.strokeStyle=active?'#ff986f':fg;c.lineWidth=active?2.5:.7;c.stroke();c.fillStyle=fg;c.font=full?'11px Consolas':'9px Consolas';c.fillText(String(n.i),n.x+(l===nodes.length-1?20:-20),n.y+3);
  }
 }
 if(full){
  c.fillStyle='#192c29';c.fillRect(-x/scale,-y/scale,canvas.width/scale,38/scale);
  c.fillStyle=fg;c.font='11px Consolas';c.textAlign='center';
  nodes.forEach((layer,l)=>c.fillText((l===0?(getLanguage()==='en'?'I':'E'):l===nodes.length-1?(getLanguage()==='en'?'O':'S'):`${getLanguage()==='en'?'H':'C'}${l}`)+` · ${sz[l]}`,layer[0].x,(24-y)/scale));
 }
 c.restore();return nodes.flat().filter(n=>n.layer>=0);
}
export function drawInspectorMap(canvas,values,grid,selected,range,masked=[],showSign=false){
 const dark=isDarkCanvas(canvas);
 const base=dark?[44,57,53]:[240,243,233],empty=dark?'#303c3b':'#e0e3db';
 const cell=24;canvas.width=grid.columns*cell;canvas.height=grid.rows*cell;const c=canvas.getContext('2d'),bound=Math.max(Math.abs(range[0]),Math.abs(range[1]))||1;
 c.fillStyle=dark?'#242e2f':'#f0f3e9';c.fillRect(0,0,canvas.width,canvas.height);
 for(let i=0;i<grid.columns*grid.rows;i++){
  const x=i%grid.columns*cell,y=Math.floor(i/grid.columns)*cell;
  if(i>=values.length){c.fillStyle=empty;c.fillRect(x,y,cell,cell);c.strokeStyle=dark?'#91a584':'#aeb8a7';c.beginPath();c.moveTo(x+5,y+5);c.lineTo(x+19,y+19);c.stroke();continue;}
  const magnitude=Math.min(1,Math.abs(values[i])/bound),k=showSign&&values[i]!==0?.18+.82*magnitude:magnitude,end=values[i]<0?(dark?[207,153,121]:[203,102,68]):(dark?[143,169,132]:[76,116,69]);
  c.fillStyle=showSign&&values[i]===0?empty:'rgb('+base.map((v,j)=>Math.round(v+(end[j]-v)*k)).join(',')+')';c.fillRect(x,y,cell,cell);
  c.strokeStyle='#142a2920';c.lineWidth=.7;c.strokeRect(x+.4,y+.4,cell-.8,cell-.8);
  if(masked[i]){c.strokeStyle='#7b837480';c.beginPath();c.moveTo(x+6,y+18);c.lineTo(x+18,y+6);c.stroke();}
 }
 const x=selected%grid.columns*cell,y=Math.floor(selected/grid.columns)*cell;
 c.strokeStyle='#fcfcf8';c.lineWidth=4;c.strokeRect(x+2,y+2,cell-4,cell-4);c.strokeStyle=dark?'#ddb197':'#a84929';c.lineWidth=2;c.strokeRect(x+2,y+2,cell-4,cell-4);
}
export function chart(svg,models,config,metric){const W=640,H=280,left=42,right=14,top=20,bottom=38;const field=metric==='loss'?'Loss':'Accuracy',time=config.mode==='time',xx=h=>time?h.trainMs/1000:h.epoch;const histories=models.flatMap(m=>m.history),maxX=Math.max(1,...histories.map(xx)),maxY=metric==='loss'?Math.max(1,...histories.flatMap(h=>[h.trainLoss,h.valLoss])):1;let out='';for(let i=0;i<=4;i++){const y=top+(H-top-bottom)*i/4;out+=`<line x1="${left}" x2="${W-right}" y1="${y}" y2="${y}" stroke="#dce2d4"/><text x="${left-7}" y="${y+4}" text-anchor="end" fill="#747e6c" font-size="10">${metric==='loss'?(maxY*(1-i/4)).toFixed(1):Math.round(100*(1-i/4))+'%'}</text>`;}for(let i=0;i<=4;i++){const x=left+(W-left-right)*i/4;out+=`<text x="${x}" y="${H-17}" text-anchor="middle" fill="#747e6c" font-size="10">${(maxX*i/4).toFixed(1)}</text>`;}models.forEach((m,i)=>{for(const set of ['train','val']){const points=m.history.map(h=>`${left+xx(h)/maxX*(W-left-right)},${top+(1-h[set+field]/maxY)*(H-top-bottom)}`).join(' ');out+=`<polyline points="${points}" fill="none" stroke="${COLORS[i%8]}" stroke-width="2" ${set==='train'?'stroke-dasharray="4 4" opacity=".5"':''}/>`;}});out+=`<text x="${W/2}" y="${H-1}" text-anchor="middle" fill="#747e6c" font-size="10">${time?'segundos de cálculo por modelo':'épocas'}</text>`;svg.innerHTML=out;}
