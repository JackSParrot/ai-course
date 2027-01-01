import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createNetwork,forward,decode,gradients,clearGradients,trainBatch,mse,snapshot,restore,inspectNeuron,inspect,random} from '../autoencoder/src/network.js';
import {dataset,reduce,resize,image} from '../autoencoder/src/data.js';
import {inspectionGrid,layout,viewerMarkup} from '../autoencoder/src/viewer.js';
import {readFile} from 'node:fs/promises';
import english from '../i18n/en.js';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

for(const task of ['autoencoder','superresolution']){
 test(task+': every visible activation and inspector contribution matches the real forward pass',()=>{
  const network=createNetwork(task),s=dataset(task,'test')[0],trace=forward(network,s.input);
  assert.equal(trace.output.length,4096);
  assert.deepEqual(trace.states.map(s=>[s.w,s.h,s.c]),task==='autoencoder'?[[64,64,1],[32,32,4],[16,16,4],[32,32,4],[32,32,4],[64,64,4],[64,64,1]]:[[32,32,1],[32,32,8],[64,64,8],[64,64,1]]);
  for(let stage=0;stage<trace.states.length;stage++)for(let index=0;index<trace.states[stage].data.length;index++){
   const d=inspectNeuron(network,trace,stage,index);assert.equal(d.activation,trace.states[stage].data[index]);
   if(d.kind==='input')continue;
   const sum=d.entries.reduce((n,e)=>{assert.equal(e.product,e.value*e.weight);if(e.inputIndex!==null)assert.equal(e.value,trace.states[stage-1].data[e.inputIndex]);return n+e.product;},d.bias);
   assert.ok(Math.abs(sum-d.sum)<1e-10);
   const activation=d.kind==='up'?sum:d.function==='tanh'?Math.tanh(sum):1/(1+Math.exp(-sum));assert.ok(Math.abs(activation-d.activation)<1e-6);
  }
  const first=inspect(network,s.input,0,0,0),detail=inspectNeuron(network,trace,1,0);assert.ok(Math.abs(first.sum-detail.sum)<1e-10);assert.ok(detail.entries.some(e=>e.padded));
  if(task==='autoencoder'){assert.equal(trace.latent.data.length,1024);assert.deepEqual(decode(network,trace.latent.data),trace.output);const code=trace.latent.data.slice();code[50]=.95;const modified=forward(network,s.input,code);assert.deepEqual(modified.output,decode(network,code));assert.notDeepEqual(modified.output,trace.output);const edited=inspectNeuron(network,modified,2,50);assert.equal(edited.overridden,true);assert.ok(Math.abs(edited.calculated-Math.tanh(edited.sum))<1e-6);assert.equal(edited.activation,code[50]);}
 });
 test(task+': backpropagation through every convolution and upsampling agrees with finite differences',()=>{
  const n=createNetwork(task),s=dataset(task)[4];clearGradients(n);gradients(n,s.input,s.target);
  for(const l of n.layers.filter(l=>l.type==='conv'))for(const key of ['w','b'])for(const index of new Set([0,Math.floor(l[key].length/2),l[key].length-1])){
   const original=l[key][index],epsilon=.003,analytic=l['g'+key][index];l[key][index]=original+epsilon;const high=mse(forward(n,s.input).output,s.target);l[key][index]=original-epsilon;const low=mse(forward(n,s.input).output,s.target);l[key][index]=original;
   const numeric=(high-low)/(2*epsilon);assert.ok(Math.abs(numeric-analytic)<2e-5+Math.abs(analytic)*.015,`${key}[${index}]: ${numeric} vs ${analytic}`);
  }
 });
 test(task+': training reduces held-out error and serialization preserves exact predictions',()=>{
  const n=createNetwork(task),train=dataset(task),val=dataset(task,'validation');const loss=()=>val.reduce((n,s)=>n+mse(forward(network,s.input).output,s.target),0)/val.length;let network=n;const before=loss();
  for(let epoch=0;epoch<30;epoch++)for(let i=0;i<train.length;i+=8)trainBatch(n,train.slice(i,i+8));
  const after=loss();assert.ok(after<before*.15,`${before} → ${after}`);
  if(task==='superresolution'){const baseline=val.reduce((n,s)=>n+mse(resize(s.input,32),s.target),0)/val.length;assert.ok(after<baseline,`${after} < ${baseline}`);}
  const copy=restore(snapshot(n),task);assert.deepEqual(forward(copy,val[0].input).output,forward(n,val[0].input).output);
  const malformed=snapshot(n);malformed.weights[0].w[0]=null;assert.throws(()=>restore(malformed,task));assert.throws(()=>restore(snapshot(n),task==='autoencoder'?'superresolution':'autoencoder'));
 });
}
test('procedural splits are deterministic, pixel-disjoint and all use valid greyscale values',()=>{
 const hashes=new Set();for(const split of ['train','validation','test'])for(const s of dataset('autoencoder',split)){
  assert.ok(s.input.every(v=>v>=0&&v<=1));const hash=createHash('sha256').update(Buffer.from(s.input.buffer)).digest('hex');assert.ok(!hashes.has(hash));hashes.add(hash);
 }
 assert.equal(hashes.size,176);assert.deepEqual(image(42),image(42));assert.notDeepEqual(image(42),image(43));
 const s=dataset('superresolution')[0];assert.deepEqual(reduce(s.target),s.input);
});
test('block averaging and the two baseline resizers preserve constant images and correct block alignment',()=>{
 const input=new Float32Array(4096).fill(.3),low=reduce(input);for(const v of low)assert.ok(Math.abs(v-.3)<1e-6);
 for(const method of ['nearest','bilinear'])assert.ok(resize(low,32,method).every(v=>Math.abs(v-.3)<1e-6));
 const impulse=new Float32Array(1024);impulse[0]=1;const nearest=resize(impulse,32,'nearest');assert.equal(nearest[0],1);assert.equal(nearest[1],1);assert.equal(nearest[64],1);assert.equal(nearest[65],1);assert.equal(nearest[2],0);
});
test('full viewer retains every activation and every filter cell keeps its 3 × 3 input-map position',()=>{
 for(const task of ['autoencoder','superresolution']){
  const network=createNetwork(task),trace=forward(network,dataset(task)[0].input),world=layout(trace.states);
  assert.deepEqual(world.layers.map(l=>l.nodes.length),trace.states.map(s=>s.data.length));
  for(const [stage,l]of world.layers.entries())for(const [i,n]of l.nodes.entries()){assert.equal(n.index,i);assert.equal(n.stage,stage);}
 }
 for(const count of [1,9,36,72]){
  const g=inspectionGrid(count);assert.equal(new Set(g.positions.map(p=>p.x+','+p.y)).size,count);
  g.positions.forEach(p=>assert.ok(p.x>=0&&p.x<g.cols&&p.y>=0&&p.y<g.rows));
  if(count>1)for(let map=0;map<count/9;map++){const block=g.positions.slice(map*9,map*9+9);assert.equal(new Set(block.map(p=>p.x)).size,3);assert.equal(new Set(block.map(p=>p.y)).size,3);}
 }
});

test('every text of both pages and the shared explorer has an English translation, and the script carries its own',async()=>{
 const pages=await Promise.all(['autoencoder','superresolution'].map(name=>read(name+'/index.html')));
 for(const source of [...pages,viewerMarkup]){
  // Blocks marked data-i18n-ignore are written by the script in both languages.
  const html=source.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<p class="route"[^>]*>[\s\S]*?<\/p>/g,'');
  const texts=[...html.matchAll(/>([^<]+)</g),...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m=>m[1].trim()).filter(t=>/[a-záéíóúñ]/i.test(t));
  assert.ok(texts.length>20);
  for(const text of texts)assert.ok(Object.hasOwn(english,text),text);
 }
 const source=await read('autoencoder/src/app.js'),pair=/say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
 assert.ok([...source.matchAll(pair)].length>80,'the script is bilingual');
 const loose=[...source.replace(pair,'').matchAll(/['`]([^'`\n]*)['`]/g)].map(m=>m[1]).filter(t=>/[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t)&&!/\$\{|=>/.test(t)&&!/^[a-z0-9 -]+$/.test(t));
 assert.deepEqual(loose,[]);
});
test('both pages keep the ideas, the real figures and the marks on what is illustrated',async()=>{
 const [auto,sr]=await Promise.all(['autoencoder','superresolution'].map(name=>read(name+'/index.html')));
 for(const idea of ['Una red puede resumir.','Nadie le escribió las reglas.','Resumir así tiene un precio.','373 parámetros','Ilustración: este filtro está elegido a mano'])assert.ok(auto.includes(idea),idea);
 for(const idea of ['Ampliar no recupera lo perdido.','Compara siempre con algo sencillo.','Plausible no es cierto.','153 parámetros','Ilustración: las camisetas están dibujadas'])assert.ok(sr.includes(idea),idea);
 const parameters=task=>createNetwork(task).layers.filter(l=>l.type==='conv').reduce((n,l)=>n+l.w.length+l.b.length,0);
 assert.equal(parameters('autoencoder'),373);assert.equal(parameters('superresolution'),153);
});
test('stripes that alternate inside each 2 × 2 block shrink to exactly the same image as a plain surface',()=>{
 const striped=Float32Array.from({length:4096},(_,i)=>Math.floor(i/64)%2?.25:.75),plain=new Float32Array(4096).fill(.5);
 assert.notDeepEqual(striped,plain);assert.deepEqual(reduce(striped),reduce(plain));
});
test('after practice, a summary with fewer numbers rebuilds the held-out drawings worse at every step',()=>{
 const network=createNetwork('autoencoder'),train=dataset('autoencoder'),held=dataset('autoencoder','test');
 for(let epoch=0;epoch<15;epoch++)for(let i=0;i<train.length;i+=8)trainBatch(network,train.slice(i,i+8));
 // The page removes first the sheet that matters least; here the average is measured over all test drawings.
 const loss=removed=>held.reduce((n,s)=>n+mse(decode(network,forward(network,s.input).latent.data.map((v,i)=>removed.includes(i%4)?0:v)),s.target),0)/held.length;
 const removed=[];let previous=loss(removed);
 while(removed.length<3){
  const next=[0,1,2,3].filter(c=>!removed.includes(c)).map(c=>({c,value:loss([...removed,c])})).reduce((a,b)=>b.value<a.value?b:a);
  assert.ok(next.value>previous,`${next.value} > ${previous}`);removed.push(next.c);previous=next.value;
 }
});
test('super-resolution: after one round the fixed rules still win; after the 30 of the page the network wins most drawings and loses the gradient',()=>{
 const network=createNetwork('superresolution'),train=dataset('superresolution'),held=dataset('superresolution','test');
 const target=Float32Array.from({length:4096},(_,i)=>.15+.7*(i%64+Math.floor(i/64))/126),gradient={input:reduce(target),target};
 const wins=s=>{const e=mse(forward(network,s.input).output,s.target);return e<mse(resize(s.input,32,'nearest'),s.target)&&e<mse(resize(s.input,32),s.target);};
 for(let epoch=0;epoch<30;epoch++){
  // The same shuffle as the worker.
  const order=Array.from({length:train.length},(_,i)=>i),rng=random(430+epoch);for(let i=order.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
  for(let i=0;i<order.length;i+=8)trainBatch(network,order.slice(i,i+8).map(k=>train[k]));
  if(epoch===0)assert.equal(held.filter(wins).length,0);
 }
 assert.equal(held.filter(wins).length,23);assert.equal(wins(gradient),false);
});
test('a test drawing can be painted on as a copy, and chapter 04 stops claiming an original once it is painted',async()=>{
 const source=await read('autoencoder/src/app.js');
 assert.match(source,/test: \(\) => input\.slice\(\)/);assert.match(source,/last = \[x, y\]; sample = 'own';/);
 const scene=(await read('superresolution/index.html')).match(/<section id="tu-dibujo"[\s\S]*?<\/section>/)[0];
 assert.doesNotMatch(scene,/original"|El original|diferencia/);
});
