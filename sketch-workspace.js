import {applyPlanVision} from './plan-vision.js?v=local24';
import {maxPlanSize, planTypes, planExtension, makePlanPackage} from './plan-package.js';
import {setupKitchenModel} from './kitchen-model.js?v=local24';

const storeName = 'drafts';

function openDraftDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('villa-madera-sketches', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Almacenamiento ocupado'));
  });
}

async function draftTransaction(mode, action) {
  const database = await openDraftDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = action(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export function setupSketchWorkspace(client) {
  const element = id => document.getElementById(id);
  const input = element('sketchPlan');
  const importButton = element('sketchImport');
  const save = element('sketchSave');
  const download = element('sketchDownload');
  const image = element('sketchImage');
  const link = element('sketchReference');
  const reference = element('sketchFile');
  const status = element('sketchStatus');
  const title = element('sketchTitle');
  const model = setupKitchenModel(element('sketchModel'));
  let account = null;
  let generation = 0;
  let plan = null;
  let previewUrl = '';
  let loading = false;

  const trace=document.createElement('div');trace.hidden=true;
  const instructions=document.createElement('p');instructions.textContent='Calibra el ancho real de la imagen completa (cm), selecciona un tipo y arrastra sobre el plano para marcar un mueble.';
  const scale=document.createElement('input');scale.type='number';scale.min='1';scale.max='1600';scale.placeholder='Ancho real de imagen en cm';
  const kind=document.createElement('select');for(const [v,t] of [['base','Gabinete bajo'],['upper','Gabinete alto'],['island','Isla'],['appliance','Electrodoméstico'],['wall','Pared'],['door','Puerta'],['window','Ventana']])kind.add(new Option(t,v));
  const board=document.createElement('canvas');board.style.cssText='width:100%;height:auto;touch-action:none;background:white';
  const note=document.createElement('p');trace.append(instructions,scale,kind,board,note);reference.after(trace);
  let start=null;
  function paintTrace(rect){if(!image.naturalWidth)return;board.width=image.naturalWidth;board.height=image.naturalHeight;const ctx=board.getContext('2d');ctx.drawImage(image,0,0);if(rect){ctx.strokeStyle='#16803b';ctx.lineWidth=Math.max(2,board.width/250);ctx.strokeRect(...rect);}}
  image.addEventListener('load',()=>{trace.hidden=false;paintTrace();});
  function pos(e){const b=board.getBoundingClientRect();return [Math.max(0,Math.min(board.width,(e.clientX-b.left)*board.width/b.width)),Math.max(0,Math.min(board.height,(e.clientY-b.top)*board.height/b.height))];}
  board.onpointerdown=e=>{if(!scale.valueAsNumber||!scale.checkValidity()){note.textContent='Introduce el ancho real de la imagen primero.';return;}start=pos(e);board.setPointerCapture(e.pointerId);};
  board.onpointermove=e=>{if(start){const [x,z]=pos(e);paintTrace([start[0],start[1],x-start[0],z-start[1]]);}};
  board.onpointercancel=()=>{start=null;paintTrace();};
  board.onpointerup=e=>{if(!start)return;const [x,z]=pos(e),s=scale.valueAsNumber/board.width;const item={type:kind.value,x:Math.min(x,start[0])*s,z:Math.min(z,start[1])*s,width:Math.abs(x-start[0])*s,depth:Math.abs(z-start[1])*s,y:kind.value==='upper'?145:kind.value==='window'?90:0,height:({upper:70,wall:250,door:210,window:110}[kind.value]||88)};start=null;const existing=model.read()?.layoutModules||[];if(item.width<4||item.depth<4||existing.length>=24){note.textContent='Área demasiado pequeña o límite de 24 módulos.';return;}model.applyLayout([...existing,item],true);note.textContent='Mueble agregado al modelo. Revisa las medidas y la escala.';};


  function showPlan() {
    trace.hidden=true;start=null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = plan ? URL.createObjectURL(plan.blob) : '';
    reference.hidden = !plan;
    image.hidden = !plan || plan.blob.type === 'application/pdf';
    if (image.hidden) image.removeAttribute('src');
    else image.src = previewUrl;
    if (plan) {
      link.href = previewUrl;
      link.textContent = 'Abrir referencia · ' + plan.name;
    } else link.removeAttribute('href');
  }

  function clear() {
    generation++;
    account = null;
    plan = null;
    loading = false;
    title.value = '';
    input.value = '';
    status.textContent = '';
    importButton.disabled = true;
    save.disabled = true;
    download.disabled = true;
    model.reset();
    showPlan();
  }

  async function open(ownerId) {
    if (!ownerId || ownerId === account) return;
    clear();
    account = ownerId;
    const current = generation;
    loading = true;
    status.textContent = 'Cargando borrador…';
    try {
      const draft = await draftTransaction('readonly', store => store.get(ownerId));
      if (current !== generation) return;
      title.value = draft?.title ?? '';
      plan = draft?.plan ?? null;
      showPlan();
      model.reset(draft?.model);
      status.textContent = draft ? 'Borrador recuperado de este navegador.' : '';
    } catch {
      if (current === generation) status.textContent = 'No se pudo leer el borrador guardado. Puedes trabajar en un boceto nuevo.';
    } finally {
      if (current === generation) {
        model.activate();
        loading = false;
        importButton.disabled = false;
        save.disabled = false;
        download.disabled = false;
      }
    }
  }

  const retry=document.createElement('button');retry.type='button';retry.textContent='Analizar plano localmente';importButton.after(retry);
  retry.onclick=async()=>{if(!account||!plan){status.textContent='Importa primero un plano.';return;}const imported=plan;const active=()=>!!account&&plan===imported;retry.disabled=true;importButton.disabled=true;try{await applyPlanVision(client,new File([imported.blob],imported.name,{type:imported.blob.type}),model,active,message=>{if(active())status.textContent=message;},true);}finally{retry.disabled=false;importButton.disabled=!account;}};
  const aiRetry=document.createElement('button');aiRetry.type='button';aiRetry.textContent='Analizar boceto con IA';importButton.after(aiRetry);
  aiRetry.onclick=async()=>{if(!account||!plan){status.textContent='Importa primero un plano.';return;}if(retry.disabled||importButton.disabled)return;const imported=plan;const active=()=>!!account&&plan===imported;aiRetry.disabled=true;retry.disabled=true;importButton.disabled=true;try{await applyPlanVision(client,new File([imported.blob],imported.name,{type:imported.blob.type}),model,active,message=>{if(active())status.textContent=message;},false);}catch(e){if(active())status.textContent='Error de análisis IA: '+String(e?.message||e);}finally{aiRetry.disabled=false;retry.disabled=false;importButton.disabled=!account;}};
  const sample=document.createElement('button');sample.type='button';sample.textContent='Prueba de reconstrucción · boceto en L';retry.after(sample);
  sample.onclick=()=>{if(!account||loading||retry.disabled)return;if(!confirm('Reemplazar el modelo de trabajo por la reconstrucción de referencia del boceto en L? El borrador guardado no cambia hasta pulsar Guardar.'))return;
    const m=(type,x,z,y,width,depth,height)=>({type,x,z,y,width,depth,height});
    const modules=[
      m('appliance',0,225,0,65,70,185),
      m('drawers',0,165,0,60,60,85),
      m('base',0,95,0,60,70,88),
      m('sink',5,105,88,48,48,3),
      m('base',0,0,0,60,95,88),
      m('base',60,0,0,65,60,88),
      m('oven',125,0,0,65,60,88),
      m('glasscabinet',0,225,190,34,70,55),
      m('upper',0,155,145,34,70,100),
      m('upper',0,85,175,34,70,70),
      m('upper',0,0,145,34,85,100),
      m('shelves',38,0,145,48,32,95),
      m('microwave',86,0,155,60,35,42),
      m('upper',86,0,197,104,35,48)
    ];
    if(model.applyLayout(modules,true))status.textContent='Reconstrucción de referencia manual del boceto en L. Medidas estimadas; no es un resultado de reconocimiento automático.';
  };
  importButton.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!account || !file) return;
    const format = planExtension(file.name);
    if (!Object.hasOwn(planTypes, format) || !file.size || file.size > maxPlanSize) {
      status.textContent = 'Elige un PDF, JPG, PNG o WebP de hasta 20 MB.';
      return;
    }
    plan = {name: file.name, blob: file.slice(0, file.size, planTypes[format])};
    showPlan();
    // Preserve the previous model until a new proposal succeeds.
    const imported = plan;
    const active = () => !!account && plan === imported;
    save.disabled = true;
    download.disabled = true;
    retry.disabled=true; aiRetry.disabled=true; importButton.disabled=true;
    try { await applyPlanVision(client, new File([imported.blob], imported.name, {type: imported.blob.type}), model, active, message => {
      if(active())status.textContent = message;
    }); } finally { retry.disabled=false; aiRetry.disabled=false; importButton.disabled=!account; }
    if (active()) {
      save.disabled = false;
      download.disabled = false;
    }
  });
  image.addEventListener('error', () => { image.hidden = true; });

  download.addEventListener('click', () => {
    if (!account || loading) return;
    const snapshot = model.read();
    if (!snapshot) return;
    const file = makePlanPackage(snapshot, plan);
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    const name = title.value.trim().replace(/[^\p{L}\p{N} _-]+/gu, '').slice(0, 90) || 'boceto-villa-madera';
    link.href = url;
    link.download = name + '.vmplano';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Plano descargado. Elige este archivo en Importar plano de una ficha.';
  });

  save.addEventListener('click', async () => {
    if (!account || loading) return;
    const owner = account;
    const current = generation;
    const draft = {title: title.value.trim(), plan, model: model.read()};
    save.disabled = true;
    status.textContent = 'Guardando borrador…';
    try {
      await draftTransaction('readwrite', store => store.put(draft, owner));
      if (current === generation) status.textContent = 'Borrador guardado en este navegador.';
    } catch {
      if (current === generation) status.textContent = 'No se pudo guardar en este navegador. Tu boceto sigue abierto.';
    } finally {
      if (current === generation) save.disabled = false;
    }
  });

  return {open, clear};
}
