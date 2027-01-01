import {NetworkViewer} from './network-viewer.js';
import {inspectNeuron,neuronSelection,finiteIndex,connectionAt,numberText} from './inspector.js';
import {PRESETS,Network,clone,sizes,parameterCount,inputVector} from './model.js';
import {loadManifest,loadSplit,validateCustom,counts} from './data.js';
import {History,translate,center,fit,stroke,validateLibrary,saveJSON} from './editors.js';
import {validateConfig,Experiment} from './experiment.js';
import {COLORS,escapeHTML as esc,drawPixels,drawNetwork,drawInspectorMap,chart,typeName} from './view.js';
import { $, element, reducedMotion } from '../../tokens/src/ui.js';
import { robot, travel } from '../../tokens/src/paper.js';
import { getLanguage, getLocale, translateText } from '../../i18n/i18n.js';

const on=(id,event,fn)=>$(id).addEventListener(event,fn),pct=x=>(100*x).toFixed(1)+'%',fmt=x=>Number(x).toFixed(5);
const keys={types:'neural-digits.topologies.v1',data:'neural-digits.images.v1',experiment:'neural-digits.experiment.v1'};let storage;try{storage=localStorage;}catch{}
let manifest,train=[],validation=[],custom=[],library={types:clone(PRESETS),selected:PRESETS.map(t=>t.id)},snapshot=null,nets=[],modelIndex=0,state='loading',sampleIndex=0,sourceLabel=null,worker=null,networkNodes=[],imageId=null,imageHistory=null,imagePixels=[],eraser=false,topDraft=null,typeId=null,maskCursor=0,inspection=null,connectionIndex=0;
function notice(message,error=false){$('notice').textContent=message;$('notice').classList.toggle('error',error);}
function guard(fn,target='notice'){return async(...args)=>{try{await fn(...args);}catch(e){if(target==='notice')notice(e.message,true);else $(target).textContent=e.message;}};}
function download(value,name){const blob=new Blob([JSON.stringify(value)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function readJSON(file,max=12000000){if(!file)throw Error('Selecciona un archivo JSON.');if(file.size>max)throw Error('El archivo supera el tamaño admitido.');return JSON.parse(await file.text());}
function configs(){return{mode:$('budget-mode').value,epochs:Number($('epochs').value),seconds:Number($('seconds').value),batchSize:Number($('batch-size').value),lr:Number($('learning-rate').value),seed:Number($('seed').value)};}
function commands(){const ready=!!snapshot,busy=state==='loading',running=state==='running',final=!!snapshot?.finalized,complete=state==='complete'||final;for(const id of ['run','step'])$(id).disabled=!ready||busy||running||complete;$('pause').disabled=!running;$('reset-experiment').disabled=busy||running;$('final-test').disabled=!complete||final||busy;for(const id of ['save-experiment','export-experiment'])$(id).disabled=!ready||running||busy;for(const id of ['restore-experiment','import-experiment'])$(id).disabled=running||busy;$('inspect-batch').disabled=!snapshot?.lastSample;$('training-state').textContent=({loading:'CARGANDO',paused:'EN PAUSA',running:'ENTRENANDO',complete:'PRESUPUESTO COMPLETO',finalized:'TEST FINAL · CONGELADO'})[state]||state;renderRace(state!=='running');}
function send(type,payload={}){if(['init','restore','final'].includes(type)){state='loading';commands();}worker.postMessage({type,...payload});}
function prepare(){validateConfig(configs());validateLibrary(library.types,library.selected);send('init',{config:configs(),types:library.types.filter(t=>library.selected.includes(t.id)),custom});}
function sampleList(){return $('sample-split').value==='train'?train:$('sample-split').value==='validation'?validation:custom.filter(s=>s.role==='practice');}
function showSample(){const list=sampleList();if(!list.length){notice('No hay imágenes libres. Crea una con el editor.');return;}sampleIndex=(sampleIndex+list.length)%list.length;const s=list[sampleIndex];mainPad.replace(Array.from(s.pixels));sourceLabel=s.label;$('input-label').textContent=`Etiqueta ${s.label}`;$('sample-info').textContent=`${sampleIndex+1} / ${list.length}`;inference();}
class PixelPad{
 constructor(canvas,pixels,changed,value=()=>255,radius=()=>.7){this.canvas=canvas;this.pixels=Array.from(pixels);this.changed=changed;this.value=value;this.radius=radius;this.history=new History(this.pixels);this.cursor=119;this.last=null;canvas.addEventListener('pointerdown',e=>{e.preventDefault();canvas.focus();canvas.setPointerCapture(e.pointerId);this.last=this.point(e);this.paint(this.last,this.last);});canvas.addEventListener('pointermove',e=>{if(!this.last)return;const next=this.point(e);this.paint(this.last,next);this.last=next;});const end=()=>{if(this.last)this.history.push(this.pixels);this.last=null;};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('lostpointercapture',end);canvas.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','Delete','Backspace'].includes(e.key)){e.preventDefault();if(e.key==='ArrowLeft')this.cursor=Math.max(0,this.cursor-1);if(e.key==='ArrowRight')this.cursor=Math.min(255,this.cursor+1);if(e.key==='ArrowUp')this.cursor=Math.max(0,this.cursor-16);if(e.key==='ArrowDown')this.cursor=Math.min(255,this.cursor+16);if([' ','Delete','Backspace'].includes(e.key)){this.pixels[this.cursor]=e.key===' '?this.value():0;this.history.push(this.pixels);this.changed(this.pixels);}this.render();}else if(e.ctrlKey&&e.key.toLowerCase()==='z'){e.preventDefault();this.moveHistory(e.shiftKey);}});canvas.addEventListener('focus',()=>this.render());canvas.addEventListener('blur',()=>this.render());this.render();}
 point(e){const r=this.canvas.getBoundingClientRect();return{x:Math.max(0,Math.min(15.99,(e.clientX-r.left)/r.width*16)),y:Math.max(0,Math.min(15.99,(e.clientY-r.top)/r.height*16))};}
 paint(a,b){stroke(this.pixels,a.x,a.y,b.x,b.y,this.value(),this.radius());this.render();this.changed(this.pixels);}
 render(){drawPixels(this.canvas,this.pixels,document.activeElement===this.canvas?this.cursor:null);}
 replace(p,reset=true){this.pixels=Array.from(p);if(reset)this.history=new History(this.pixels);else this.history.push(this.pixels);this.render();this.changed(this.pixels);}
 moveHistory(redo=false){this.pixels=redo?this.history.redo():this.history.undo();this.render();this.changed(this.pixels);}
}
const mainPad=new PixelPad($('draw-canvas'),Array(256).fill(0),()=>{sourceLabel=null;$('input-label').textContent='Dibujo libre';inference();});
const imagePad=new PixelPad($('image-canvas'),Array(256).fill(0),p=>{imagePixels=Array.from(p);},()=>eraser?0:Number($('brush-value').value),()=>Number($('brush-size').value));
const networkViewer=new NetworkViewer((layer,neuron)=>{$('layer-picker').value=layer;$('neuron-picker').value=neuron;inference();});
function activeNetwork(){return nets[modelIndex];}
function selection(){return neuronSelection(activeNetwork(),$('layer-picker').value,$('neuron-picker').value);}
function layerOptions(net){
 const selected=selection(),options=net.layers.map((l,i)=>`<option value="${i}">${i===net.layers.length-1?'Salida':`Oculta ${i+1}`} · ${l.b.length}</option>`).join('');
 if($('layer-picker').dataset.shape!==net.sizes.join(',')){$('layer-picker').innerHTML=options;$('layer-picker').dataset.shape=net.sizes.join(',');}
 $('layer-picker').value=selected.layer;
}
function inference(){const net=activeNetwork();if(!net)return;
 layerOptions(net);const {layer,neuron}=selection();$('neuron-picker').max=net.layers[layer].b.length-1;$('neuron-picker').value=neuron;
 inspection=inspectNeuron(net,mainPad.pixels,layer,neuron);const f=inspection.trace,confidence=f.probabilities[f.prediction],threshold=Number($('threshold').value)/100;
 $('prediction').textContent=confidence<threshold?'?':f.prediction;$('confidence').textContent=pct(confidence);$('parameter-count').textContent=parameterCount(net.topology).toLocaleString(getLocale(),{useGrouping:'always'});$('shape').textContent=sizes(net.topology).join(' → ');$('epoch-count').textContent=(snapshot.models[modelIndex].epoch+snapshot.models[modelIndex].cursor/(train.length+snapshot.custom.filter(s=>s.role==='train').length)).toFixed(2);$('model-state').textContent=snapshot.models[modelIndex].batches?'PESOS APRENDIDOS':'SIN ENTRENAR';$('prediction-note').textContent=snapshot.models[modelIndex].batches?'Cada dibujo se predice sin actualizar pesos. Softmax no es una garantía de acierto; un trazo distinto de MNIST puede confundir a la red.':'Una red sin entrenar solo tiene pesos aleatorios. Una probabilidad alta no garantiza que acierte.';
 $('probabilities').innerHTML=Array.from(f.probabilities,(p,i)=>`<div class="prob-row ${i===f.prediction?'winner':''}"><span>${i}</span><div class="prob-track"><div class="prob-fill" style="width:${p*100}%"></div></div><span>${pct(p)}</span></div>`).join('');

 networkNodes=drawNetwork($('network-canvas'),net,f,{layer,neuron});networkViewer.update(net,f,{layer,neuron});renderNeuronInspector();if($('contribution-dialog').open)renderContributions();}
function renderNeuronInspector(){
 const r=inspection;if(!r)return;const modelName=typeName(activeNetwork().topology);connectionIndex=finiteIndex(connectionIndex,r.terms.length);const i=connectionIndex,t=r.terms[i],num=numberText;
 $('neuron-context').textContent=`${modelName} · ${r.output?'Salida':'Oculta '+(r.layer+1)} · neurona ${r.neuron} · ${say('lote','batch')} ${snapshot.models[modelIndex].batches}`;
 $('input-source').textContent=r.inputDescription;
 $('mapping-caption').textContent=`Índices 0–${r.terms.length-1}, por filas: ${r.grid.columns} columnas.${r.grid.rows*r.grid.columns>r.terms.length?' Las celdas rayadas no tienen entrada.':''}`;
 $('connection-index').max=r.terms.length-1;$('connection-index').value=i;
 $('previous-connection').disabled=i===0;$('next-connection').disabled=i===r.terms.length-1;
 drawInspectorMap($('weight-canvas'),r.weights,r.grid,i,[-r.weightBound,r.weightBound]);
 drawInspectorMap($('neuron-input-canvas'),r.input,r.grid,i,r.inputRange,r.masked);
 drawInspectorMap($('contribution-canvas'),r.contributions,r.grid,i,[-r.contributionBound,r.contributionBound],r.masked,true);
 $('contribution-scale').textContent=r.contributionBound?`Rango: −${num(r.contributionBound)} … +${num(r.contributionBound)}`:'Todas las contribuciones son 0';
 $('contribution-sum').innerHTML=`<span>SUMA DE LA TERCERA IMAGEN</span><p><output id="positive-contributions">+${num(r.contributionTotals.positive)}</output> + (<output id="negative-contributions">${num(r.contributionTotals.negative)}</output>) = s = <output id="contribution-total">${num(r.weightedSum)}</output></p><small>${r.contributionTotals.zero} de ${r.contributions.length} conexiones aportan cero. Es la suma ponderada de abajo, antes de añadir el sesgo b.</small>`;
 $('contribution-canvas').setAttribute('aria-label',`Contribuciones de ${modelName}, capa ${r.layer+1}, neurona ${r.neuron}. Índice ${i}: ${num(t.a)} × ${num(t.w)} = ${num(t.contribution)}. Verde suma; coral resta; gris cero.`);
 $('weight-scale').textContent=r.weightBound?`Color: −${num(r.weightBound)} … +${num(r.weightBound)}`:'Todos los pesos son 0';
 $('input-scale').textContent=`Color: ${num(r.inputRange[0])} … ${num(r.inputRange[1])}`;
 const source=r.inputKind==='pixels'?`píxel (${i%16}, ${Math.floor(i/16)})`:`neurona ${i} de oculta ${r.layer}`;
 $('weight-canvas').setAttribute('aria-label',`Pesos de ${modelName}, capa ${r.layer+1}, neurona ${r.neuron}. Índice ${i}: ${num(t.w)}. Verde positivo; coral negativo.`);
 $('neuron-input-canvas').setAttribute('aria-label',`Entrada real: ${r.inputKind==='pixels'?'píxeles transformados':'activaciones anteriores'}. Índice ${i}, ${source}: ${num(t.a)}.`);
 $('connection-detail').innerHTML=`<b>Conexión i = <span id="connection-id">${i}</span> · ${source}</b>${r.masked[i]?'<p>Silenciada por la máscara: aᵢ = 0, aunque su peso exista.</p>':''}<div><span>Entrada aᵢ</span><output id="connection-input">${num(t.a)}</output><span>Peso wᵢ</span><output id="connection-weight">${num(t.w)}</output></div><p>aᵢ × wᵢ = <output id="connection-product">${num(t.contribution)}</output></p>`;
 let activationText;
 if(r.output){const s=r.softmax;activationText=`softmax(z)${r.neuron} = exp(${num(r.z)} − ${num(s.maximum)}) / ${num(s.denominator)} = ${num(r.activation)}<small>Denominador = Σₖ exp(zₖ − máximo), con los 10 logits.</small>`;}
 else activationText=r.activationKind==='relu'?`ReLU(z) = max(0, ${num(r.z)}) = ${num(r.activation)}`:r.activationKind==='tanh'?`tanh(${num(r.z)}) = ${num(r.activation)}`:`sigmoide(z) = 1 / (1 + exp(−z)) = ${num(r.activation)}`;
 $('neuron-summary').innerHTML=`<div class="bias-readout"><span>Sesgo b · se añade una vez</span><output id="neuron-bias">${num(r.bias)}</output></div><div class="neuron-calculation"><span>1 · SUMA PONDERADA</span><p>s = Σᵢ(aᵢ × wᵢ) = <output id="neuron-sum">${num(r.weightedSum)}</output></p><span>2 · SUMAR EL SESGO</span><p>z = ${num(r.weightedSum)} + (${num(r.bias)}) = <output id="neuron-z">${num(r.z)}</output></p><span>3 · ACTIVAR</span><p id="neuron-activation-rule">${activationText}</p><div class="neuron-output"><span>${r.output?'Salida · probabilidad del dígito '+r.neuron:'Salida hacia la siguiente capa'}</span><output id="neuron-activation">${num(r.activation)}</output></div></div>`;
}
function renderContributions(){const r=inspection;if(!r)return;const modelName=typeName(activeNetwork().topology);$('contribution-equation').textContent=`${modelName} · capa ${r.layer+1}, neurona ${r.neuron}: Σ(a × w) ${numberText(r.weightedSum)} + sesgo ${numberText(r.bias)} = z ${numberText(r.z)} → ${r.activationKind} = ${numberText(r.activation)}`;
 $('contribution-rows').innerHTML=[...r.terms].sort((a,b)=>Math.abs(b.contribution)-Math.abs(a.contribution)).map(t=>`<tr${t.i===connectionIndex?' class="selected" aria-current="true"':''} data-connection-index="${t.i}"><td>i=${t.i} · ${r.layer===0?`píxel (${t.i%16}, ${Math.floor(t.i/16)})`:`oculta ${r.layer} · neurona ${t.i}`}</td><td>${numberText(t.a)}</td><td class="${t.w<0?'negative':'positive'}">${numberText(t.w)}</td><td>${numberText(t.contribution)}</td></tr>`).join('');}
function chooseConnection(value){if(!inspection)return;connectionIndex=finiteIndex(value,inspection.terms.length);renderNeuronInspector();if($('contribution-dialog').open)renderContributions();}
on('connection-index','input',()=>{if($('connection-index').value!=='')chooseConnection($('connection-index').value);});
on('connection-index','change',()=>chooseConnection($('connection-index').value));
on('previous-connection','click',()=>chooseConnection(connectionIndex-1));on('next-connection','click',()=>chooseConnection(connectionIndex+1));
for(const id of ['weight-canvas','neuron-input-canvas','contribution-canvas']){
 on(id,'click',e=>{if(!inspection)return;const rect=$(id).getBoundingClientRect(),i=connectionAt(inspection.grid,(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);if(i!==null)chooseConnection(i);});
 on(id,'keydown',e=>{if(!inspection)return;const changes={ArrowLeft:-1,ArrowRight:1,ArrowUp:-inspection.grid.columns,ArrowDown:inspection.grid.columns};if(e.key==='Home'||e.key==='End'||Object.hasOwn(changes,e.key)){e.preventDefault();chooseConnection(e.key==='Home'?0:e.key==='End'?inspection.terms.length-1:connectionIndex+changes[e.key]);}});
}
function selectModel(){modelIndex=Number($('model-picker').value)||0;const net=activeNetwork();if(!net)return;$('layer-picker').innerHTML=net.layers.map((l,i)=>`<option value="${i}">${i===net.layers.length-1?'Salida':`Oculta ${i+1}`} · ${l.b.length}</option>`).join('');$('neuron-picker').value=0;inference();renderTraining();}
function renderTraining(){if(!snapshot)return;const denominator=train.length+snapshot.custom.filter(s=>s.role==='train').length;$('comparison').querySelector('tbody').innerHTML=snapshot.models.map((m,i)=>{const h=m.history.at(-1);return`<tr data-model="${i}" class="${i===modelIndex?'selected':''}" tabindex="0"><td><span style="color:${COLORS[i%8]}">●</span> <span data-i18n-ignore>${esc(typeName(m.network.topology))}</span><small>${sizes(m.network.topology).join(' → ')}</small></td><td>${parameterCount(m.network.topology).toLocaleString(getLocale(),{useGrouping:'always'})}</td><td>${(m.epoch+m.cursor/denominator).toFixed(2)}</td><td>${h?pct(h.trainAccuracy):'—'}</td><td>${h?pct(h.valAccuracy):'—'}</td><td>${(m.trainMs/1000).toFixed(2)} s</td><td>${m.test?pct(m.test.accuracy):'Reservado'}</td></tr>`;}).join('');chart($('learning-chart'),snapshot.models,snapshot.config,$('chart-metric').value);$('chart-legend').innerHTML=snapshot.models.map((m,i)=>`<span><i class="legend-dot" style="background:${COLORS[i%8]}"></i>${esc(typeName(m.network.topology))}</span>`).join('');const c=snapshot.config;$('experiment-description').textContent=`Semilla ${c.seed} · ${say('lote','batch')} ${c.batchSize} · η ${c.lr} · ${c.mode==='epochs'?c.epochs+' épocas':c.seconds+' s por modelo'} · ${denominator} train / ${500+snapshot.custom.filter(s=>s.role==='validation').length} val`;
 const last=snapshot.models[modelIndex].last;if(last)$('last-update').textContent=`Último lote de ${typeName(snapshot.models[modelIndex].network.topology)}: pérdida ${fmt(last.loss)} · aciertos ${pct(last.accuracy)} · norma ∇ ${fmt(last.gradientNorm)} · factor de recorte ${fmt(last.clip)}. Peso observado: ${fmt(last.weightBefore)} − ${c.lr} × ${fmt(last.gradient)} × ${fmt(last.clip)} = ${fmt(last.weightAfter)}.`;
 if(snapshot.finalized){const result=snapshot.models[modelIndex].test;$('final-results').innerHTML=`<h3>Evaluación final · ${esc(typeName(snapshot.models[modelIndex].network.topology))}</h3><p>${result.count} imágenes · precisión ${pct(result.accuracy)} · pérdida ${result.loss.toFixed(4)}. Filas: etiqueta real; columnas: predicción.</p><div class="table-scroll"><table class="confusion"><thead><tr><th>Real ↓ / pred. →</th>${Array.from({length:10},(_,i)=>`<th>${i}</th>`).join('')}</tr></thead><tbody>${result.confusion.map((row,i)=>`<tr><th>${i}</th>${row.map((n,j)=>`<td style="background:${i===j?'var(--confusion-match,#dae9cb)':'var(--confusion-miss,#f4eee5)'}">${n}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="small">Este experimento está congelado. Si usas estos resultados para elegir otra red, trata este test como validación y busca un nuevo conjunto externo.</p>`;}else $('final-results').textContent='';}
function received(event){const msg=event.data;if(msg.type==='error'){state=snapshot?.finalized?'finalized':snapshot?'paused':'error';notice(msg.message,true);commands();return;}snapshot=msg.experiment;state=snapshot.finalized?'finalized':msg.state;nets=snapshot.models.map(m=>Network.restore(m.network));const old=String(modelIndex);$('model-picker').innerHTML=nets.map((n,i)=>`<option value="${i}">${esc(typeName(n.topology))}</option>`).join('');modelIndex=Math.min(modelIndex,nets.length-1);$('model-picker').value=String(modelIndex);const net=activeNetwork();if($('layer-picker').options.length!==net.layers.length){$('layer-picker').innerHTML=net.layers.map((l,i)=>`<option value="${i}">${i===net.layers.length-1?'Salida':`Oculta ${i+1}`} · ${l.b.length}</option>`).join('');}commands();inference();renderTraining();if(state==='complete')notice('Presupuesto completado. Compara validación y coste antes de abrir el test final.');if(state==='finalized')notice('Test evaluado una vez; el experimento está congelado. Guarda o exporta tus resultados.');}
function openImage(s=null){imageId=s?.id?.startsWith('user-')?s.id:null;$('image-name').value=s?.name||'Mi dígito';$('image-label').value=s?.label??0;$('image-role').value=s?.role||'practice';imagePad.replace(s?.pixels||Array(256).fill(0));$('image-error').textContent='';$('image-dialog').showModal();}
async function persistCustom(next){await validateCustom(next,manifest);saveJSON(storage,keys.data,{version:1,samples:next});custom=clone(next);renderData();}
function renderData(){const a=custom.filter(s=>s.role==='train'),v=custom.filter(s=>s.role==='validation');$('custom-counts').textContent=`Propias: ${a.length} entrenamiento, ${v.length} validación, ${custom.length-a.length-v.length} libres. Por clase en train: [${counts(a).join(', ')}]. Val: [${counts(v).join(', ')}].`;$('custom-library').innerHTML=custom.length?custom.map((s,i)=>`<div class="sample-card"><canvas id="sample-thumb-${i}" width="64" height="64"></canvas><span><span data-i18n-ignore>${esc(s.name)}</span> · etiqueta ${s.label}</span><select aria-label="Uso de ${esc(s.name)}" data-role-index="${i}"><option value="practice" ${s.role==='practice'?'selected':''}>Libre</option><option value="train" ${s.role==='train'?'selected':''}>Entrenamiento</option><option value="validation" ${s.role==='validation'?'selected':''}>Validación</option></select><button data-edit-index="${i}">Editar</button><button data-delete-index="${i}">Eliminar</button></div>`).join(''):'<p class="small">Aún no hay imágenes propias. Crea una o importa una biblioteca.</p>';custom.forEach((s,i)=>drawPixels($(`sample-thumb-${i}`),s.pixels));}
function currentType(){return topDraft.types.find(t=>t.id===typeId);}
function typePreview(){const t=currentType();for(const b of document.getElementById('type-list').querySelectorAll('[data-type]')){const row=topDraft.types.find(x=>x.id===b.dataset.type);if(row)b.innerHTML=esc(row.name)+'<small>'+sizes(row).join(' → ')+' '+(topDraft.selected.includes(row.id)?'●':'')+'</small>';}$('type-shape').textContent=sizes(t).join(' → ');$('type-params').textContent=`${parameterCount(t).toLocaleString(getLocale(),{useGrouping:'always'})} ${say('parámetros','parameters')} · ${t.mask.filter(Boolean).length} ${say('píxeles activos','active pixels')}`;$('selected-types').textContent=`${say('Asignados','Assigned')}: ${topDraft.selected.map(id=>topDraft.types.find(t=>t.id===id)?.name).join(', ')||say('ninguno','none')}`;try{const n=new Network(t);drawNetwork($('type-preview-canvas'),n,null,{layer:-1,neuron:-1},false);$('topology-error').textContent='Borrador sin aplicar. Cancelar descarta los cambios.';}catch(e){$('topology-error').textContent=e.message;}drawPixels($('mask-canvas'),t.mask.map(v=>v?160:0),document.activeElement===$('mask-canvas')?maskCursor:null);}
function renderTypes(){const t=currentType();$('type-list').innerHTML=topDraft.types.map(x=>`<button class="type-option ${x.id===typeId?'selected':''}" data-type="${esc(x.id)}">${esc(x.name)}<small>${sizes(x).join(' → ')} ${topDraft.selected.includes(x.id)?'●':''}</small></button>`).join('');$('type-name').value=t.name;$('input-mode').value=t.inputMode;$('activation').value=t.activation;$('include-type').checked=topDraft.selected.includes(t.id);$('hidden-layers').innerHTML=t.hidden.map((n,i)=>`<div><span>Capa ${i+1}</span><input aria-label="Neuronas capa ${i+1}" data-layer="${i}" type="number" min="1" max="128" value="${n}"><span>neuronas</span><button data-remove-layer="${i}" aria-label="Quitar capa ${i+1}">×</button></div>`).join('');$('add-layer').disabled=t.hidden.length>=4;$('delete-type').disabled=topDraft.types.length===1;typePreview();}
function openTypes(){topDraft=clone(library);typeId=topDraft.types[0].id;renderTypes();$('topology-dialog').showModal();}
function newType(duplicate){if(topDraft.types.length>=24)throw Error('Máximo 24 tipos.');const t=clone(duplicate?currentType():PRESETS[1]);t.id='type-'+crypto.randomUUID();t.name=duplicate?(t.name.slice(0,39)+' copia'):'Mi red';topDraft.types.push(t);typeId=t.id;renderTypes();}
for(const b of document.querySelectorAll('[data-close]'))b.addEventListener('click',()=>$(b.dataset.close).close());
on('model-picker','change',selectModel);on('layer-picker','change',()=>{$('neuron-picker').value=0;inference();});on('neuron-picker','input',inference);on('threshold','input',()=>{$('threshold-value').textContent=`${$('threshold').value}% · por debajo muestra «?»`;inference();});on('network-canvas','click',e=>{const r=$('network-canvas').getBoundingClientRect(),x=(e.clientX-r.left)/r.width*560,y=(e.clientY-r.top)/r.height*360;const n=networkNodes.find(n=>Math.hypot(n.x-x,n.y-y)<15);if(n){$('layer-picker').value=n.layer;$('neuron-picker').value=n.i;inference();}});
on('open-contributions','click',()=>{renderContributions();$('contribution-dialog').showModal();});on('clear-drawing','click',()=>mainPad.replace(Array(256).fill(0),false));on('center-drawing','click',()=>mainPad.replace(center(mainPad.pixels),false));on('undo-drawing','click',()=>mainPad.moveHistory());on('redo-drawing','click',()=>mainPad.moveHistory(true));on('next','click',()=>{sampleIndex++;showSample();});on('previous','click',()=>{sampleIndex--;showSample();});on('sample-split','change',()=>{sampleIndex=0;showSample();});
on('open-image','click',()=>openImage());on('edit-current','click',()=>openImage({pixels:mainPad.pixels,label:sourceLabel??0}));on('brush','click',()=>{eraser=false;$('brush').setAttribute('aria-pressed','true');$('eraser').setAttribute('aria-pressed','false');});on('eraser','click',()=>{eraser=true;$('brush').setAttribute('aria-pressed','false');$('eraser').setAttribute('aria-pressed','true');});on('image-undo','click',()=>imagePad.moveHistory());on('image-redo','click',()=>imagePad.moveHistory(true));on('image-clear','click',()=>imagePad.replace(Array(256).fill(0),false));on('image-center','click',()=>imagePad.replace(center(imagePad.pixels),false));for(const [id,dx,dy]of[['shift-left',-1,0],['shift-right',1,0],['shift-up',0,-1],['shift-down',0,1]])on(id,'click',()=>imagePad.replace(translate(imagePad.pixels,dx,dy),false));
on('save-image','click',guard(async()=>{const s={id:imageId||'user-'+crypto.randomUUID(),name:$('image-name').value.trim(),label:Number($('image-label').value),role:$('image-role').value,pixels:Array.from(imagePad.pixels)};const next=custom.filter(x=>x.id!==s.id);next.push(s);await persistCustom(next);mainPad.replace(s.pixels);sourceLabel=s.label;$('input-label').textContent=`Etiqueta ${s.label}`;$('image-dialog').close();notice('Imagen guardada. Entrará en el próximo experimento según su uso.');},'image-error'));
on('open-data','click',()=>{renderData();$('data-dialog').showModal();});on('data-new','click',()=>{$('data-dialog').close();openImage();});on('custom-library','change',guard(async e=>{const i=Number(e.target.dataset.roleIndex);if(!Number.isInteger(i))return;const next=clone(custom);next[i].role=e.target.value;try{await persistCustom(next);$('data-error').textContent='Uso guardado para el próximo experimento.';}catch(err){renderData();throw err;}},'data-error'));on('custom-library','click',guard(async e=>{if(e.target.dataset.editIndex!==undefined){const s=custom[Number(e.target.dataset.editIndex)];$('data-dialog').close();openImage(s);}if(e.target.dataset.deleteIndex!==undefined){await persistCustom(custom.filter((_,i)=>i!==Number(e.target.dataset.deleteIndex)));}},'data-error'));
on('export-data','click',()=>download({format:'neural-digits-images',version:1,samples:custom},'digit-images.json'));on('import-data','click',()=>$('data-file').click());on('data-file','change',guard(async e=>{const o=await readJSON(e.target.files[0],1200000);e.target.value='';if(o.format!=='neural-digits-images'||o.version!==1||!Array.isArray(o.samples))throw Error('Biblioteca no compatible.');await persistCustom([...custom,...o.samples.map(s=>({...s,id:'user-'+crypto.randomUUID()}))]);$('data-error').textContent='Biblioteca importada y guardada.';},'data-error'));
on('open-topologies','click',openTypes);on('type-list','click',e=>{const b=e.target.closest('[data-type]');if(b){typeId=b.dataset.type;renderTypes();}});on('type-name','input',()=>{currentType().name=$('type-name').value;typePreview();});on('input-mode','change',()=>{currentType().inputMode=$('input-mode').value;typePreview();});on('activation','change',()=>{currentType().activation=$('activation').value;typePreview();});on('include-type','change',guard(()=>{topDraft.selected=topDraft.selected.filter(id=>id!==typeId);if($('include-type').checked)topDraft.selected.push(typeId);renderTypes();},'topology-error'));on('add-layer','click',()=>{if(currentType().hidden.length<4)currentType().hidden.push(32);renderTypes();});on('hidden-layers','input',e=>{if(e.target.dataset.layer!==undefined){currentType().hidden[Number(e.target.dataset.layer)]=Number(e.target.value);typePreview();}});on('hidden-layers','click',e=>{if(e.target.dataset.removeLayer!==undefined){currentType().hidden.splice(Number(e.target.dataset.removeLayer),1);renderTypes();}});on('new-type','click',guard(()=>newType(false),'topology-error'));on('duplicate-type','click',guard(()=>newType(true),'topology-error'));on('delete-type','click',()=>{if(topDraft.types.length<=1)return;topDraft.types=topDraft.types.filter(t=>t.id!==typeId);topDraft.selected=topDraft.selected.filter(id=>id!==typeId);typeId=topDraft.types[0].id;renderTypes();});on('mask-all','click',()=>{currentType().mask=Array(256).fill(1);typePreview();});on('mask-center','click',()=>{currentType().mask=Array.from({length:256},(_,i)=>i%16>=2&&i%16<14&&Math.floor(i/16)>=2&&Math.floor(i/16)<14?1:0);typePreview();});on('mask-canvas','click',e=>{const r=$('mask-canvas').getBoundingClientRect(),i=Math.floor((e.clientY-r.top)/r.height*16)*16+Math.floor((e.clientX-r.left)/r.width*16);if(i>=0&&i<256){maskCursor=i;currentType().mask[i]=1-currentType().mask[i];typePreview();}});on('mask-canvas','keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))return;e.preventDefault();maskCursor=Math.max(0,Math.min(255,maskCursor+({ArrowLeft:-1,ArrowRight:1,ArrowUp:-16,ArrowDown:16}[e.key]||0)));if(e.key===' ')currentType().mask[maskCursor]=1-currentType().mask[maskCursor];typePreview();});
on('save-types','click',guard(()=>{validateLibrary(topDraft.types,topDraft.selected);saveJSON(storage,keys.types,topDraft);library=clone(topDraft);$('topology-dialog').close();notice('Biblioteca guardada. Pulsa Preparar desde cero para entrenar estas asignaciones.');},'topology-error'));on('export-types','click',guard(()=>{validateLibrary(topDraft.types,topDraft.selected);download({format:'neural-digits-topologies',version:1,...topDraft},'digit-topologies.json');},'topology-error'));on('import-types','click',()=>$('types-file').click());on('types-file','change',guard(async e=>{const o=await readJSON(e.target.files[0],200000);e.target.value='';if(o.format!=='neural-digits-topologies'||o.version!==1)throw Error('Biblioteca de tipos no compatible.');validateLibrary(o.types,o.selected);topDraft={types:clone(o.types),selected:[...o.selected]};typeId=topDraft.types[0].id;renderTypes();},'topology-error'));
on('reset-experiment','click',guard(prepare));on('run','click',()=>{state='running';commands();send('run');});on('pause','click',()=>send('pause'));on('step','click',()=>send('step'));on('inspect-batch','click',()=>{const s=snapshot.lastSample;if(!s)return;mainPad.replace(s.pixels);sourceLabel=s.label;$('input-label').textContent=`Último lote · etiqueta ${s.label}`;$('model-picker').value=s.modelIndex;selectModel();});on('final-test','click',()=>send('final'));on('chart-metric','change',renderTraining);function chooseRow(e){const row=e.target.closest('[data-model]');if(row){$('model-picker').value=row.dataset.model;selectModel();}}on('comparison','click',chooseRow);on('comparison','keydown',e=>{if(e.key==='Enter')chooseRow(e);});
on('save-experiment','click',guard(()=>{saveJSON(storage,keys.experiment,snapshot);notice('Experimento guardado en este navegador. Exporta JSON para llevar una copia.');}));on('restore-experiment','click',guard(()=>{const saved=storage?.getItem(keys.experiment);if(!saved)throw Error('No hay un experimento guardado en este navegador.');send('restore',{experiment:JSON.parse(saved)});}));on('export-experiment','click',()=>download(snapshot,'neural-digits-experiment.json'));on('import-experiment','click',()=>$('experiment-file').click());on('experiment-file','change',guard(async e=>{const o=await readJSON(e.target.files[0]);e.target.value='';send('restore',{experiment:o});}));
async function boot(){commands();manifest=await loadManifest();[train,validation]=await Promise.all([loadSplit(manifest,'train'),loadSplit(manifest,'validation')]);const warnings=[];try{const o=JSON.parse(storage?.getItem(keys.types)||'null');if(o){validateLibrary(o.types,o.selected);library=o;}}catch{warnings.push('No se pudo leer la biblioteca de tipos; se conserva el dato original.');}try{const o=JSON.parse(storage?.getItem(keys.data)||'null');if(o){if(o.version!==1)throw Error();await validateCustom(o.samples,manifest);custom=o.samples;}}catch{warnings.push('No se pudo leer la biblioteca de imágenes; se conserva el dato original.');}$('image-label').innerHTML=Array.from({length:10},(_,i)=>`<option value="${i}">${i}</option>`).join('');worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});worker.onmessage=received;worker.onerror=e=>{state='error';commands();notice(`El entrenador no pudo arrancar: ${e.message}`,true);};showSample();startTalk();prepare();notice(warnings.join(' ')||'MNIST listo · 3.000 imágenes equilibradas. Explora una imagen o entrena tus modelos.');}

// ---------- The talk: four scenes above the lab ----------
// Every sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const number = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const share = value => number(value * 100) + ' %';
const speech = (...content) => element('div', 'paper-speech', ...content);
const SAMPLES = [4, 7, 3, 0, 9, 2, 5, 1, 8, 6];
const goTo = id => $(id).scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });

// Ink on paper: the sheet behind the canvas comes from the page.
function drawInk(canvas, pixels, cursor = null, grid = true) {
  const c = canvas.getContext('2d'), s = canvas.width / 16;
  c.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 256; i++) if (pixels[i]) { c.fillStyle = `rgba(43,51,46,${pixels[i] / 255})`; c.fillRect(i % 16 * s, Math.floor(i / 16) * s, s, s); }
  if (grid) {
    c.strokeStyle = 'rgba(120,110,85,.28)'; c.lineWidth = 1; c.beginPath();
    for (let i = 1; i < 16; i++) { c.moveTo(i * s, 0); c.lineTo(i * s, canvas.height); c.moveTo(0, i * s); c.lineTo(canvas.width, i * s); }
    c.stroke();
  }
  if (cursor !== null) { c.strokeStyle = '#b1603f'; c.lineWidth = 4; c.strokeRect(cursor % 16 * s + 2, Math.floor(cursor / 16) * s + 2, s - 4, s - 4); }
}
class InkPad extends PixelPad {
  render() { drawInk(this.canvas, this.pixels, document.activeElement === this.canvas && this.canvas.matches(':focus-visible') ? this.cursor : this.mark ?? null); }
}
const thumbnail = pixels => { const canvas = element('canvas'); canvas.width = canvas.height = 64; drawInk(canvas, pixels, null, false); return canvas; };

// ---------- 1 · A drawing is a list of numbers ----------
let numberStep = 0, numberSample = 0;
const cells = Array.from({ length: 256 }, (_, i) => { const cell = element('span'); cell.style.setProperty('--row', Math.floor(i / 16)); return cell; });
$('number-grid').append(...cells);
const strip = element('canvas'); strip.width = 256; strip.height = 1; $('number-strip').append(strip);
const numberPad = new InkPad($('number-pad'), Array(256).fill(0), () => renderNumbers());
function renderNumbers() {
  const pixels = numberPad.pixels, c = strip.getContext('2d');
  cells.forEach((cell, i) => {
    const value = String(pixels[i]);
    if (cell.textContent === value) return;
    cell.textContent = value; cell.style.setProperty('--ink', pixels[i] / 255); cell.className = pixels[i] > 120 ? 'dark' : pixels[i] ? 'some' : '';
  });
  c.clearRect(0, 0, 256, 1);
  pixels.forEach((v, i) => { c.fillStyle = `rgba(43,51,46,${v / 255})`; c.fillRect(i, 0, 1, 1); });
}
function numberScene(announce = false) {
  $('number-side').classList.toggle('waiting', numberStep === 0);
  $('number-row').classList.toggle('waiting', numberStep < 2);
  $('number-hint').textContent = say('Aquí saldrán sus números', 'Its numbers will appear here');
  $('number-grid').setAttribute('aria-label', say('Los 256 números del dibujo, en 16 filas de 16', 'The 256 numbers of the drawing, in 16 rows of 16'));
  $('number-robot').replaceChildren(robot(), speech(say('256 números', '256 numbers')));
  $('numbers-next').textContent = [say('Pasarlo a números', 'Turn it into numbers'), say('Ponerlos en fila', 'Put them in a row'), say('Siguiente: cómo aprende ↓', 'Next: how it learns ↓')][numberStep];
  $('numbers-next').disabled = !train.length; $('numbers-other').disabled = !train.length;
  $('numbers-reset').disabled = numberStep === 0;
  const status = !train.length ? say('Cargando los dibujos…', 'Loading the drawings…') : [
    say('El papel tiene 16 × 16 casillas. También puedes pintar encima.', 'The paper has 16 × 16 squares. You can also paint on it.'),
    say('Una casilla, un número. Pinta en el papel y mira cómo cambian.', 'One square, one number. Paint on the paper and watch them change.'),
    say('Así entran en la red: uno detrás de otro. No recibe la forma, solo esta lista.', 'This is how they enter the network: one after another. It does not get the shape, only this list.'),
  ][numberStep];
  $('numbers-status').textContent = status;
  if (announce) $('numbers-live').textContent = status;
}
// Pointing at a square, on either side, marks the same place on both.
function markSquare(index) {
  if (numberStep === 0) index = null;
  cells.forEach((cell, i) => cell.classList.toggle('marked', i === index));
  if (numberPad.mark !== index) { numberPad.mark = index; numberPad.render(); }
}
$('number-pad').addEventListener('pointermove', e => { const p = numberPad.point(e); markSquare(Math.floor(p.y) * 16 + Math.floor(p.x)); });
$('number-grid').addEventListener('pointerover', e => { const i = cells.indexOf(e.target); if (i >= 0) markSquare(i); });
for (const id of ['number-pad', 'number-grid']) $(id).addEventListener('pointerleave', () => markSquare(null));
const loadNumber = () => numberPad.replace(validation.filter(s => s.label === SAMPLES[numberSample % 10])[1].pixels);
$('numbers-next').addEventListener('click', () => { if (numberStep === 2) return goTo('practica'); numberStep += 1; numberScene(true); });
$('numbers-other').addEventListener('click', () => { numberSample += 1; loadNumber(); });
$('numbers-clear').addEventListener('click', () => { numberPad.replace(Array(256).fill(0), false); $('number-pad').focus(); });
$('numbers-reset').addEventListener('click', () => { numberStep = 0; numberSample = 0; loadNumber(); numberScene(true); $('numbers-next').focus(); });

// ---------- 2 · Practice changes the numbers ----------
// The same experiment the lab runs, with the direct network only and small enough for the page itself.
const PRACTICE = { mode: 'epochs', epochs: 10, seconds: 5, batchSize: 32, lr: .12, seed: 42 };
const LOOK = 40;
let practice, untrained, example = null, goal = 0, frame = 0, lastFrame = 0, credit = 0, lastPaint = 0, stages = [];
const exam = [], sheets = [];
const practiceData = () => ({ train, validation });
const model = () => practice.models[0];
const roundBatches = () => Math.ceil(train.length / PRACTICE.batchSize);
const allBatches = () => roundBatches() * PRACTICE.epochs;
const drawingsSeen = () => model().epoch * train.length + model().cursor;
const parameters = () => parameterCount(PRESETS[0]);
function newPractice() {
  practice = new Experiment([PRESETS[0]], PRACTICE, manifest.id);
  practice.initialize(practiceData());
  untrained ??= Network.restore(model().network.serialize());
  example = null; goal = 0; credit = 0;
}
function setUpPractice() {
  // Four drawings of each digit, always the first ones, one digit per column.
  for (let row = 0; row < LOOK / 10; row++) for (let digit = 0; digit < 10; digit++) {
    const sample = validation.filter(s => s.label === digit)[row], mark = element('b'), cell = element('div', 'exam-cell', thumbnail(sample.pixels), mark);
    exam.push({ sample, cell, mark });
  }
  $('exam-grid').append(...exam.map(e => e.cell));
  for (let digit = 0; digit < 10; digit++) {
    const canvas = element('canvas'); canvas.width = canvas.height = 64;
    sheets.push(canvas); $('weight-sheets').append(element('figure', '', canvas, element('figcaption', '', String(digit))));
  }
  newPractice();
}
function practiceStep() {
  const before = Network.restore(model().network.serialize());
  practice.step(practiceData());
  const sample = practice.lastSample;
  example = { sample, answer: before.forward(inputVector(sample.pixels, before.topology)).prediction };
}
function drawExample() {
  const right = example && example.answer === example.sample.label;
  $('practice-robot').replaceChildren(robot({ mood: example && !right ? 'lost' : 'ok' }), speech(example ? say(`Digo ${example.answer}`, `I say ${example.answer}`) : say('Aún no he practicado', 'No practice yet')));
  $('practice-card').replaceChildren(...(example
    ? [thumbnail(example.sample.pixels), element('p', right ? 'right' : 'wrong', element('b', '', right ? '✓' : '✗'), say(` Era un ${example.sample.label}`, ` It was a ${example.sample.label}`))]
    : [element('p', '', say('Aquí llegarán los dibujos con su solución', 'Drawings will arrive here with their answers'))]));
  $('practice-card').classList.toggle('empty', !example);
}
function drawWeights() {
  const { w } = model().network.layers[0], bound = Math.max(...w.map(Math.abs)) * .5;
  sheets.forEach((canvas, digit) => {
    const c = canvas.getContext('2d'); c.clearRect(0, 0, 64, 64);
    for (let i = 0; i < 256; i++) {
      const value = w[digit * 256 + i];
      c.fillStyle = `rgba(${value > 0 ? '47,110,62' : '196,82,48'},${Math.min(1, Math.abs(value) / bound)})`; c.fillRect(i % 16 * 4, Math.floor(i / 16) * 4, 4, 4);
    }
  });
}
let score = null;
function drawExam() {
  const net = model().network;
  score = net.evaluate(validation);
  for (const { sample, cell, mark } of exam) {
    const right = net.forward(inputVector(sample.pixels, net.topology)).prediction === sample.label;
    cell.classList.toggle('right', right); mark.textContent = right ? '✓' : '✗';
  }
  drawScore();
}
const hits = () => Math.round(score.accuracy * score.count);
function drawScore() {
  $('exam-score').replaceChildren(element('strong', '', say(`${hits()} de ${score.count}`, `${hits()} of ${score.count}`)), say(` aciertos · ${share(score.accuracy)}`, ` right · ${share(score.accuracy)}`));
  $('exam-grid').setAttribute('aria-label', say(`40 dibujos del examen: acierta ${exam.filter(e => e.cell.classList.contains('right')).length}`, `40 exam drawings: ${exam.filter(e => e.cell.classList.contains('right')).length} right`));
}
function practiceText(announce = false) {
  const seen = model().batches, done = seen >= allBatches(), running = goal > seen;
  $('practice-next').textContent = running ? say('❚❚ Pausa', '❚❚ Pause')
    : seen === 0 ? say('Practicar con 32 dibujos', 'Practise with 32 drawings')
    : seen < roundBatches() ? say('Terminar la primera vuelta', 'Finish the first round')
    : done ? say('Ahora dibuja tú ↓', 'Now you draw ↓')
    : say(`Seguir hasta la vuelta ${PRACTICE.epochs}`, `Keep going to round ${PRACTICE.epochs}`);
  $('practice-next').disabled = false; $('practice-reset').disabled = seen === 0;
  $('practice-count').textContent = say(`${number(drawingsSeen())} dibujos practicados`, `${number(drawingsSeen())} drawings practised`);
  $('practice-round').textContent = seen === 0 ? '' : say(`vuelta ${Math.min(PRACTICE.epochs, model().epoch + Math.sign(model().cursor))} de ${PRACTICE.epochs}`, `round ${Math.min(PRACTICE.epochs, model().epoch + Math.sign(model().cursor))} of ${PRACTICE.epochs}`);
  const status = seen === 0 ? say('Empieza con números al azar. En el examen acierta poco más o menos lo que acertarías sin mirar.', 'It starts with random numbers. In the exam it scores about what you would get with your eyes closed.')
    : running ? say('Dibujo, respuesta, solución y retoque. Mira cómo sube el examen.', 'Drawing, answer, solution and a small change. Watch the exam score rise.')
    : done ? say(`Diez vueltas a los mismos dibujos. En la mesa azul se adivinan formas que nadie ha dibujado: han salido de practicar. Aun así falla ${score.count - hits()} de ${score.count}.`, `Ten rounds of the same drawings. On the blue desk you can make out shapes nobody drew: they came from practice. It still gets ${score.count - hits()} of ${score.count} wrong.`)
    : seen === 1 ? say('Una tanda: 32 dibujos con su solución y un retoque muy pequeño. Todavía falla casi todo.', 'One batch: 32 drawings with their answers and a very small change. It still gets nearly everything wrong.')
    : seen < roundBatches() ? say('En pausa, a mitad de la primera vuelta.', 'Paused, halfway through the first round.')
    : say(`Ha visto cada dibujo ${number(model().epoch)} ${model().epoch === 1 ? 'vez' : 'veces'}, y ya acierta dibujos nuevos que nunca le han enseñado.`, `It has seen each drawing ${model().epoch === 1 ? 'once' : number(model().epoch) + ' times'}, and it already gets new drawings right that it was never shown.`);
  $('practice-status').textContent = status;
  if (announce) $('practice-live').textContent = [$('practice-count').textContent, $('exam-score').textContent, status].join('\n');
}
function paintPractice(announce) { drawExample(); drawWeights(); drawExam(); practiceText(announce); talkAnswer(); }
function settle() { stages.forEach(clearTimeout); stages = []; }
function stopPractice() { cancelAnimationFrame(frame); frame = 0; goal = 0; }
function practiceFrame(now) {
  const elapsed = Math.min(100, now - lastFrame), slow = model().batches < roundBatches(); lastFrame = now;
  // The first round is slow enough to follow; the rest goes faster. Never hold the page for long.
  credit = Math.min(12, credit + elapsed * (slow ? .022 : .12));
  const start = performance.now();
  while (credit >= 1 && model().batches < goal && performance.now() - start < 14) { credit -= 1; practiceStep(); }
  if (model().batches >= goal) { stopPractice(); return paintPractice(true); }
  if (now - lastPaint > 160) { lastPaint = now; paintPractice(false); }
  frame = requestAnimationFrame(practiceFrame);
}
function runPractice(target) {
  settle(); goal = target; credit = 0; lastFrame = lastPaint = performance.now();
  paintPractice(true); frame = requestAnimationFrame(practiceFrame);
}
$('practice-next').addEventListener('click', () => {
  settle();
  if (frame) { stopPractice(); return paintPractice(true); }
  const seen = model().batches;
  if (seen >= allBatches()) return goTo('dibuja');
  if (seen > 0) return runPractice(seen < roundBatches() ? roundBatches() : allBatches());
  // The first batch goes one thing at a time: the drawing, the numbers and then the exam.
  practiceStep(); drawExample(); practiceText();
  if (reducedMotion) return paintPractice(true);
  travel($('practice-card'), $('practice-next').getBoundingClientRect(), { duration: 600 });
  stages = [setTimeout(drawWeights, 900), setTimeout(() => paintPractice(true), 1500)];
});
$('practice-reset').addEventListener('click', () => { settle(); stopPractice(); newPractice(); paintPractice(true); $('practice-next').focus(); });

// ---------- 3 · Using it does not change it ----------
let answerMode = null, talkSample = 0, talkNote = null, talkTimer = 0, talkFitted = Array(256).fill(0), talkInput = talkFitted;
// The network gets the drawing at the size and place of the ones it practised with. Moving it moves both.
const talkPad = new InkPad($('talk-pad'), Array(256).fill(0), pixels => { talkNote = null; talkInput = talkFitted = fit(pixels); talkAnswer(); });
const talkSeen = element('canvas'); talkSeen.width = talkSeen.height = 128; $('talk-seen').prepend(talkSeen);
const inkOf = pixels => pixels.reduce((sum, v) => sum + v, 0);
const trained = () => practice && model().batches > 0;
const usesTrained = () => trained() && answerMode !== 'before';
const talkPrediction = () => { const net = usesTrained() ? model().network : untrained; return net.forward(inputVector(talkInput, net.topology)); };
function talkStatus(answer) {
  if (!answer) return say('Dibújalo como quieras: antes de leerlo, la página lo centra y le da el tamaño de los dibujos con los que practicó.', 'Draw it however you like: before it is read, the page centres it and gives it the size of the drawings it practised with.');
  if (!usesTrained()) return say('Esta red tiene los números al azar. Si acierta, es por suerte. Pulsa «Después de practicar».', 'This network has random numbers. If it is right, it is luck. Press “After practice”.');
  if (talkNote?.kind === 'shift') return talkNote.before === answer.prediction
    ? say(`Dos casillas a la derecha y sigue diciendo ${answer.prediction}. Muévelo otra vez o prueba con otro.`, `Two squares to the right and it still says ${answer.prediction}. Move it again or try another one.`)
    : say(`Antes decía ${talkNote.before} y ahora ${answer.prediction}. Tú ves el mismo dibujo; a la red le llegan los números en otro sitio.`, `It said ${talkNote.before} before and now ${answer.prediction}. You see the same drawing; the network gets the numbers in other places.`);
  if (talkNote?.kind === 'sample') return talkNote.label === answer.prediction
    ? say(`Era un ${talkNote.label}: acierta. Nunca había practicado con este dibujo.`, `It was a ${talkNote.label}: correct. It never practised with this drawing.`)
    : say(`Era un ${talkNote.label} y dice ${answer.prediction}: falla. Siempre elige uno, aunque se equivoque.`, `It was a ${talkNote.label} and it says ${answer.prediction}: wrong. It always picks one, even when it is mistaken.`);
  return say(`¿Ha acertado? A veces se equivoca: en el examen falla ${score.count - hits()} de ${score.count}. Dibujar no cambia sus ${number(parameters())} números.`, `Did it get it right? Sometimes it is wrong: in the exam it misses ${score.count - hits()} of ${score.count}. Drawing does not change its ${number(parameters())} numbers.`);
}
function talkAnswer() {
  if (!practice) return;
  const empty = inkOf(talkPad.pixels) < 300, answer = empty ? null : talkPrediction(), running = goal > model().batches;
  $('talk-hint').hidden = !empty;
  drawInk(talkSeen, talkInput, null, false);
  const words = running && answerMode === 'after' ? say(`Practicando… vuelta ${model().epoch + 1} de ${PRACTICE.epochs}`, `Practising… round ${model().epoch + 1} of ${PRACTICE.epochs}`) : say('¿Qué número es?', 'What number is it?');
  $('talk-seat').replaceChildren(robot(), speech(...(answer
    ? [element('strong', '', String(answer.prediction)), ' ', element('span', '', say(`${share(answer.probabilities[answer.prediction])} de su apuesta`, `${share(answer.probabilities[answer.prediction])} of its bet`))]
    : [words])));
  $('talk-bars').replaceChildren(...Array.from({ length: 10 }, (_, digit) => {
    const value = answer ? answer.probabilities[digit] : 0, fill = element('i'), column = element('div', answer?.prediction === digit ? 'best' : '', element('small', '', value >= .01 ? share(value) : ''), element('span', '', fill), element('b', '', String(digit)));
    fill.style.height = value * 100 + '%';
    return column;
  }));
  $('talk-bars').setAttribute('aria-label', answer ? say(`Reparto de la apuesta entre los diez dígitos. Gana el ${answer.prediction}.`, `How the bet is split between the ten digits. ${answer.prediction} wins.`) : say('Sin dibujo no hay apuesta', 'No drawing, no bet'));
  $('draw-mode').replaceChildren(...[['before', say('Antes de practicar', 'Before practice')], ['after', say('Después de practicar', 'After practice')]].map(([mode, text]) => {
    const button = element('button', 'paper-choice', text); button.type = 'button'; button.dataset.mode = mode;
    button.setAttribute('aria-pressed', String((mode === 'after') === usesTrained())); return button;
  }));
  for (const id of ['talk-clear', 'talk-center']) $(id).disabled = empty;
  $('talk-shift').disabled = empty || [talkPad.pixels, talkInput].some(pixels => pixels.some((v, i) => v > 60 && i % 16 > 13));
  $('talk-status').textContent = talkStatus(answer);
  clearTimeout(talkTimer);
  talkTimer = setTimeout(() => { $('talk-live').textContent = [$('talk-seat').textContent, $('talk-status').textContent].join('\n'); }, 700);
}
$('draw-mode').addEventListener('click', e => {
  const mode = e.target.closest('[data-mode]')?.dataset.mode;
  if (!mode) return;
  answerMode = mode;
  if (mode === 'after' && !trained()) runPractice(allBatches()); else talkAnswer();
  $('draw-mode').querySelector(`[data-mode=${mode}]`).focus();
});
function changeTalk(pixels, note, input = fit(pixels), fitted = input) { talkPad.replace(pixels, false); talkNote = note; talkInput = input; talkFitted = fitted; talkAnswer(); }
$('talk-clear').addEventListener('click', () => { changeTalk(Array(256).fill(0), null); $('talk-pad').focus(); });
$('talk-shift').addEventListener('click', () => changeTalk(translate(talkPad.pixels, 2, 0), { kind: 'shift', before: talkPrediction().prediction }, translate(talkInput, 2, 0), talkFitted));
$('talk-center').addEventListener('click', () => changeTalk(center(talkPad.pixels), null, talkFitted));
$('talk-sample').addEventListener('click', () => { const sample = validation[talkSample = (talkSample + 137) % validation.length]; changeTalk(sample.pixels, { kind: 'sample', label: sample.label }, Array.from(sample.pixels)); });

// ---------- 4 · Bigger is not always better: the lab's own experiment, in one picture ----------
let raceKey = '', raceRows = [], raceStart = null;
const raceShare = m => { const c = snapshot.config; return Math.min(1, c.mode === 'time' ? m.trainMs / (c.seconds * 1000) : (m.epoch + m.cursor / raceDrawings()) / c.epochs); };
const raceDrawings = () => train.length + snapshot.custom.filter(s => s.role === 'train').length;
const raceProgress = () => snapshot.models.reduce((sum, m) => sum + raceShare(m), 0) / snapshot.models.length;
const accuracyOf = m => m.history.at(-1)?.valAccuracy ?? 0;
const points = value => number(Math.abs(value) * 100, 1);
function raceStatus() {
  if (state === 'error') return translateText($('notice').textContent);
  if (!snapshot || state === 'loading') return say('Preparando las redes…', 'Setting up the networks…');
  const ordered = raceRows.map(r => snapshot.models[r.index]), small = ordered[0], big = ordered.at(-1);
  if (!ordered.some(m => m.batches)) return say('Sin practicar, todas aciertan más o menos 1 de cada 10. Pulsa y mira las barras verdes.', 'Without practice they all get about 1 in 10 right. Press the button and watch the green bars.');
  const ratio = parameterCount(big.network.topology) / parameterCount(small.network.topology);
  if (ordered.length < 2 || ratio < 1.2) return say('Añade redes de otros tamaños en el laboratorio para comparar.', 'Add networks of other sizes in the lab to compare.');
  const gain = accuracyOf(big) - accuracyOf(small), best = ordered.reduce((a, b) => accuracyOf(b) > accuracyOf(a) ? b : a);
  const first = gain > 0
    ? say(`«${typeName(big.network.topology)}» tiene ${number(ratio)} veces más números que «${typeName(small.network.topology)}» y acierta ${points(gain)} puntos más.`, `“${typeName(big.network.topology)}” has ${number(ratio)} times as many numbers as “${typeName(small.network.topology)}” and scores ${points(gain)} points higher.`)
    : say(`«${typeName(big.network.topology)}» tiene ${number(ratio)} veces más números que «${typeName(small.network.topology)}» y no acierta más.`, `“${typeName(big.network.topology)}” has ${number(ratio)} times as many numbers as “${typeName(small.network.topology)}” and does no better.`);
  if (state === 'running') return first;
  return first + ' ' + (best !== big
    ? say(`«${typeName(best.network.topology)}», más pequeña, acierta más que ella.`, `“${typeName(best.network.topology)}”, a smaller one, beats it.`)
    : say(`También costó ${number(big.trainMs / Math.max(1, small.trainMs))} veces más cálculo.`, `It also took ${number(big.trainMs / Math.max(1, small.trainMs))} times the computing.`));
}
function buildRace() {
  raceRows = snapshot.models.map((m, index) => ({ index, count: parameterCount(m.network.topology) })).sort((a, b) => a.count - b.count);
  const most = raceRows.at(-1).count;
  $('race').replaceChildren(element('div', 'race-row race-head', element('span'), element('span', '', say('Números que ajustar', 'Numbers to adjust')), element('span', '', say('Aciertos con dibujos nuevos', 'New drawings it gets right'))),
    ...raceRows.map(row => {
      const size = element('i'); size.style.width = row.count / most * 100 + '%';
      row.fill = element('i'); row.value = element('b');
      return element('div', 'race-row', element('strong', '', typeName(snapshot.models[row.index].network.topology)), element('span', 'race-size', element('span', 'race-track', size), element('b', '', number(row.count))), element('span', 'race-score', element('span', 'race-track', row.fill), row.value));
    }));
}
function renderRace(announce = false) {
  const busy = !snapshot || state === 'loading', running = state === 'running';
  if (snapshot) {
    const key = getLanguage() + JSON.stringify(snapshot.models.map(m => [m.network.topology.id, m.network.topology.name, m.network.topology.hidden]));
    if (key !== raceKey) { raceKey = key; buildRace(); }
    for (const row of raceRows) { const value = accuracyOf(snapshot.models[row.index]); row.fill.style.width = value * 100 + '%'; row.value.textContent = number(value * 100, 1) + ' %'; }
  }
  const started = snapshot?.models.some(m => m.batches), over = state === 'complete' || state === 'finalized', count = snapshot?.models.length ?? 0;
  $('race-next').textContent = busy ? say('Preparando…', 'Getting ready…') : running ? say('❚❚ Pausa', '❚❚ Pause') : over ? say('Tres ideas para llevar ↓', 'Three ideas to take away ↓') : started ? say('Seguir', 'Keep going') : count === 1 ? say('Entrenar la red', 'Train the network') : say(`Entrenar las ${count} redes`, `Train all ${count} networks`);
  $('race-next').disabled = busy; $('race-reset').disabled = busy || running || !started;
  const { mode, epochs } = snapshot?.config ?? {}, round = snapshot ? Math.min(...snapshot.models.map(m => m.epoch)) : 0;
  $('race-round').textContent = !started ? '' : mode === 'time' ? share(raceProgress()) : say(`Vuelta ${Math.min(epochs, round + (snapshot.models.some(m => m.cursor) ? 1 : 0))} de ${epochs}`, `Round ${Math.min(epochs, round + (snapshot.models.some(m => m.cursor) ? 1 : 0))} of ${epochs}`);
  // Time left, measured on this computer since the button was pressed.
  let left = '';
  if (running && snapshot) {
    const done = raceProgress(), now = performance.now();
    raceStart ??= { done, now };
    if (done - raceStart.done > .04) left = Math.max(5, Math.ceil((now - raceStart.now) * (1 - done) / (done - raceStart.done) / 5000) * 5);
  } else raceStart = null;
  $('race-left').textContent = left ? say(`quedan unos ${left} s`, `about ${left} s left`) : '';
  $('race-status').textContent = raceStatus();
  if (announce) $('race-live').textContent = $('race-status').textContent;
}
$('race-next').addEventListener('click', () => { if (state === 'running') $('pause').click(); else if (state === 'complete' || state === 'finalized') goTo('ideas'); else $('run').click(); });
$('race-reset').addEventListener('click', () => { $('reset-experiment').click(); });

function startTalk() { loadNumber(); numberScene(); setUpPractice(); paintPractice(); renderRace(); }
function renderTalk() { numberScene(); if (practice) { drawExample(); drawScore(); practiceText(); talkAnswer(); } renderRace(); }

// A link to a folded part of the lab opens it first.
function openFolded() {
  const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1)), fold = target && target.closest('details');
  if (fold && !fold.open) { fold.open = true; target.scrollIntoView(); }
}
addEventListener('hashchange', openFolded); openFolded();

document.addEventListener('languagechange', () => {
  nets.forEach((net, i) => { $('model-picker').options[i].textContent = typeName(net.topology); });
  inference(); renderTraining(); renderTalk();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  inference(); renderTraining();
  if ($('topology-dialog').open) typePreview();
});
numberScene(); renderRace();
boot().catch(e => { state = 'error'; commands(); notice(e.message, true); $('numbers-status').textContent = translateText(e.message); });
