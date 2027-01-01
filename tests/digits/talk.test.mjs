import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import english from '../../i18n/en.js';
import {PRESETS,inputVector,parameterCount} from '../../digits/src/model.js';
import {Experiment} from '../../digits/src/experiment.js';
import {fit,stroke,translate} from '../../digits/src/editors.js';

const read=path=>readFile(new URL('../../digits/'+path,import.meta.url),'utf8');
const manifest=JSON.parse(await read('data/manifest.json')),data={};
for(const role of ['train','validation']){
 const bytes=await readFile(new URL(`../../digits/data/${role}.bin`,import.meta.url));
 data[role]=manifest.splits[role].records.map((record,i)=>({...record,pixels:bytes.subarray(i*256,(i+1)*256)}));
}

test('every text of the chapter 02 page has an English translation, and the talk script carries its own',async()=>{
 const html=(await read('index.html')).replace(/<script[\s\S]*?<\/script>/g,'');
 const texts=[...html.matchAll(/>([^<]+)</g),...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m=>m[1].trim()).filter(t=>/[a-záéíóúñ]/i.test(t));
 const same=new Set(['wᵢ','aᵢ','aᵢ × wᵢ','Train','p = softmax(Wa + b)','ReLU','Tanh']);
 for(const text of texts)if(!same.has(text))assert.ok(Object.hasOwn(english,text),text);
 const app=await read('src/app.js'),source=app.slice(app.indexOf('// ---------- The talk')),pair=/say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
 assert.ok(source.length>1000);assert.ok([...source.matchAll(pair)].length>55,'the talk is bilingual');
 const loose=[...source.replace(/\/\/.*$/gm,'').replace(pair,'').matchAll(/['`]([^'`\n]*)['`]/g)].map(m=>m[1])
  .filter(t=>/[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t)&&!/\$\{|=>/.test(t)&&!/^[a-z0-9 -]+$/.test(t));
 assert.deepEqual(loose,[]);
});

test('the lab keeps its editors, inspector, comparison and storage, and its links still work',async()=>{
 const html=await read('index.html'),app=await read('src/app.js'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length,'ids are unique');
 for(const id of ['training','guide','draw-canvas','network-canvas','comparison','learning-chart','final-test','save-experiment','restore-experiment','export-experiment','import-experiment','open-data','open-image','open-topologies','neuron-inspection','image-dialog','data-dialog','network-dialog','topology-dialog','contribution-dialog'])assert.ok(ids.includes(id),id);
 for(const match of app.matchAll(/\$\('([a-z][a-z0-9-]*)'\)/g))assert.ok(ids.includes(match[1])||/^(positive|negative|contribution|connection|neuron)-/.test(match[1]),match[1]);
});

test('the practice scene is true: 2.570 numbers, chance before, over four in five new drawings after ten rounds',async()=>{
 const app=await read('src/app.js'),[,rounds,batch,lr,seed]=app.match(/const PRACTICE = \{ mode: 'epochs', epochs: (\d+), seconds: 5, batchSize: (\d+), lr: ([.\d]+), seed: (\d+) \}/).map(Number);
 assert.deepEqual([rounds,batch,lr,seed],[10,32,.12,42]);
 assert.equal(parameterCount(PRESETS[0]),2570);assert.equal(data.train.length,2000);assert.equal(data.validation.length,500);
 const experiment=new Experiment([PRESETS[0]],{mode:'epochs',epochs:rounds,seconds:5,batchSize:batch,lr,seed},manifest.id),model=experiment.models[0];
 experiment.initialize(data);assert.ok(model.history[0].valAccuracy<.2);
 experiment.step(data);assert.ok(model.network.evaluate(data.validation).accuracy<.25,'one batch is a very small change');
 while(!experiment.complete())experiment.step(data);
 assert.equal(model.batches,Math.ceil(2000/batch)*rounds);assert.ok(model.history.at(-1).valAccuracy>.8);
 // Using the network leaves its numbers exactly as they were.
 const before=model.network.serialize();
 for(const sample of data.validation.slice(0,50))model.network.forward(inputVector(sample.pixels,model.network.topology));
 assert.deepEqual(model.network.serialize(),before);
});

test('a freehand drawing reaches the network at the size and place of the practice drawings',()=>{
 const experiment=new Experiment([PRESETS[0]],{mode:'epochs',epochs:10,seconds:5,batchSize:32,lr:.12,seed:42},manifest.id);
 experiment.initialize(data);while(!experiment.complete())experiment.step(data);
 const net=experiment.models[0].network,says=pixels=>net.forward(inputVector(pixels,net.topology)).prediction;
 const ring=(cx,cy,rx,ry,from,to)=>Array.from({length:17},(_,i)=>{const a=(from+(to-from)*i/16)*Math.PI/180;return[cx+rx*Math.cos(a),cy+ry*Math.sin(a)];});
 // One plain way to write each digit, in a box one unit high.
 const digits=[[ring(.33,.5,.33,.5,-90,-450)],[[[.1,0],[.1,1]]],[[...ring(.32,.28,.3,.28,190,390),[0,1],[.65,1]]],[[...ring(.28,.25,.3,.25,200,430),...ring(.28,.74,.34,.26,-80,160)]],
  [[[.4,0],[0,.65],[.68,.65]],[[.48,.35],[.48,1]]],[[[.1,0],[.05,.45],...ring(.25,.7,.33,.3,-100,150)],[[.1,0],[.62,0]]],[[[.5,0],[.2,.25],[.03,.6],...ring(.3,.72,.28,.28,190,-180)]],[[[0,0],[.6,0],[.2,1]]],
  [[...ring(.3,.25,.25,.25,-60,-270),...ring(.3,.75,.3,.25,-90,270),...ring(.3,.25,.25,.25,90,-60)]],[[...ring(.3,.28,.28,.28,0,-360),[.55,1]]]];
 let raw=0,fitted=0,total=0;
 digits.forEach((strokes,digit)=>{for(const height of [9,11,13])for(const [dx,dy] of [[0,0],[-1.5,0],[1.5,.5]]){
  const pixels=Array(256).fill(0),at=([x,y])=>[8+dx+(x-.32)*height,8+dy+(y-.5)*height];
  for(const line of strokes)for(let i=1;i<line.length;i++)stroke(pixels,...at(line[i-1]),...at(line[i]),255,.7);
  total++;raw+=says(pixels)===digit;fitted+=says(fit(pixels))===digit;
 }});
 assert.ok(fitted/total>.8,`${fitted} of ${total}`);assert.ok(fitted>raw*1.5,`${raw} raw, ${fitted} fitted`);
 // Where it was drawn does not matter, and an empty sheet stays empty.
 const seven=Array(256).fill(0);stroke(seven,4,4,9,4,255);stroke(seven,9,4,6,12,255);
 assert.deepEqual(fit(translate(seven,2,1)),fit(seven));assert.deepEqual(fit(Array(256).fill(0)),Array(256).fill(0));
});
