const messages = {
  not_configured: 'El análisis automático está pendiente de conectar con Gemini. El plano queda como referencia.',
  quota: 'Gemini alcanzó su cuota de solicitudes. Intenta más tarde.',
  provider: 'Gemini no pudo procesar el plano. Revisa la disponibilidad de la clave y del modelo.',
  unsupported: 'No se pudo identificar una distribución de cocina en este plano. Puedes usar el archivo como referencia.',
  file: 'El análisis admite PDF, JPG, PNG y WebP de hasta 20 MB.',
  session: 'Vuelve a iniciar sesión para analizar el plano.',
  owner: 'Solo la cuenta propietaria puede analizar planos.'
};


async function localPlan(file,model,active,report){
  let img;
  if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){report('Preparando PDF para reconocimiento local…');const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';const doc=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;try{const page=await doc.getPage(1);const v=page.getViewport({scale:1});const viewport=page.getViewport({scale:Math.min(2,1600/Math.max(v.width,v.height))});const pageCanvas=document.createElement('canvas');pageCanvas.width=Math.ceil(viewport.width);pageCanvas.height=Math.ceil(viewport.height);await page.render({canvasContext:pageCanvas.getContext('2d'),viewport}).promise;img=await createImageBitmap(pageCanvas);}finally{await doc.destroy();}}else if(file.type.startsWith('image/'))img=await createImageBitmap(file);else return false;
  const canvas=document.createElement('canvas'),s=Math.min(1,700/Math.max(img.width,img.height));
  canvas.width=Math.round(img.width*s);canvas.height=Math.round(img.height*s);
  const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close();
  const w=canvas.width,h=canvas.height,d=ctx.getImageData(0,0,w,h).data;
  const ink=(x,y)=>{const i=(y*w+x)*4;return d[i+3]>128&&(d[i]+d[i+1]+d[i+2])/3<155;};
  const lines=(horizontal)=>{const out=[],outer=horizontal?h:w,inner=horizontal?w:h;for(let a=1;a<outer-1;a++){let start=-1,last=-1;for(let b=0;b<inner;b++){if(horizontal?ink(b,a):ink(a,b)){if(start<0)start=b;last=b;}if(start>=0&&(b-last>2||b===inner-1)){if(last-start>=inner*.035)out.push({a,start,end:last});start=-1;}}}return out.sort((a,b)=>(b.end-b.start)-(a.end-a.start)).slice(0,90);};
  const H=lines(true),V=lines(false),rects=[];
  for(let i=0;i<H.length;i++){if(i%5===0){await new Promise(resolve=>setTimeout(resolve,0));if(!active())return false;}for(let j=i+1;j<H.length;j++){const a=H[i],b=H[j],top=Math.min(a.a,b.a),bottom=Math.max(a.a,b.a),dy=bottom-top;if(dy<h*.035||dy>h*.85)continue;const left=Math.round((a.start+b.start)/2),right=Math.round((a.end+b.end)/2),dx=right-left;if(dx<w*.035||dx>w*.85||Math.abs(a.start-b.start)>5||Math.abs(a.end-b.end)>5)continue;const side=x=>V.some(v=>Math.abs(v.a-x)<=4&&v.start<=top+5&&v.end>=bottom-5);if(!side(left)||!side(right))continue;if(rects.some(r=>Math.abs(r.left-left)<7&&Math.abs(r.top-top)<7&&Math.abs(r.right-right)<7&&Math.abs(r.bottom-bottom)<7))continue;rects.push({left,right,top,bottom});}}
  if(!active()||!rects.length)return false;
  const dialog=document.createElement('dialog');const title=document.createElement('p');title.textContent='Se detectaron '+rects.length+' contornos rectangulares. Confirma los elementos detectados y su tipo; descarta textos y símbolos.';dialog.append(title);
  const preview=document.createElement('canvas');preview.width=w;preview.height=h;preview.style.cssText='width:100%;max-height:45vh;object-fit:contain';dialog.append(preview);const pc=preview.getContext('2d');
  const scale=document.createElement('input');scale.type='number';scale.min='1';scale.max='1600';scale.step='any';scale.placeholder='Ancho real de toda la imagen (cm)';dialog.append(scale);const read=document.createElement('button');read.type='button';read.textContent='Leer medidas del plano';const detected=document.createElement('div');dialog.append(read,detected);read.onclick=async()=>{read.disabled=true;detected.textContent='Leyendo texto…';let worker;try{const lib=await import('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/+esm');worker=await lib.createWorker('eng');const result=await worker.recognize(canvas);const raw=result.data.text;detected.textContent='Texto detectado (verifica unidades y cotas): '+raw.slice(0,1500);if(!raw.trim())detected.textContent='No se encontraron medidas legibles.';}catch{detected.textContent='No se pudo cargar el lector de texto.';}finally{if(worker)await worker.terminate();read.disabled=false;}};
  const choices=rects.sort((a,b)=>((b.right-b.left)*(b.bottom-b.top))-((a.right-a.left)*(a.bottom-a.top))).slice(0,24).map((r,i)=>{const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';const kind=document.createElement('select');for(const [v,t] of [['base','Gabinete bajo'],['upper','Gabinete alto'],['island','Isla'],['appliance','Electrodoméstico'],['wall','Pared'],['door','Puerta'],['window','Ventana'],['drawers','Cajonera'],['shelves','Estantería abierta'],['glasscabinet','Gabinete de vidrio'],['oven','Estufa con horno'],['microwave','Microondas']])kind.add(new Option(t,v));const ratio=Math.max(r.right-r.left,r.bottom-r.top)/Math.max(1,Math.min(r.right-r.left,r.bottom-r.top));if(ratio>7)kind.value='wall';label.append(check,' Contorno '+(i+1)+' ',kind);dialog.append(label);return {r,check,kind};});
  const paint=()=>{pc.drawImage(canvas,0,0);pc.font='bold 14px sans-serif';choices.forEach(({r,check},i)=>{pc.strokeStyle=check.checked?'#008000':'#d06000';pc.lineWidth=2;pc.strokeRect(r.left,r.top,r.right-r.left,r.bottom-r.top);pc.fillStyle=pc.strokeStyle;pc.fillText(String(i+1),r.left+2,r.top+15);});};choices.forEach(x=>x.check.onchange=paint);paint();
  const suggest=document.createElement('button');suggest.type='button';suggest.textContent='Seleccionar propuesta automática';suggest.onclick=()=>{const accepted=[];for(const item of choices){const r=item.r;const area=(r.right-r.left)*(r.bottom-r.top);const overlap=accepted.some(t=>{const intersection=Math.max(0,Math.min(t.right,r.right)-Math.max(t.left,r.left))*Math.max(0,Math.min(t.bottom,r.bottom)-Math.max(t.top,r.top));return intersection/Math.max(1,area)>.65;});item.check.checked=!overlap;if(!overlap)accepted.push(r);}paint();};dialog.append(suggest);const ok=document.createElement('button'),cancel=document.createElement('button');ok.textContent='Generar 3D seleccionado';cancel.textContent='Cancelar';const feedback=document.createElement('p');feedback.setAttribute('role','alert');feedback.style.cssText='color:#a33;font-weight:bold';ok.type=cancel.type='button';dialog.append(feedback,ok,cancel);dialog.style.cssText='max-width:min(90vw,700px);max-height:85vh;overflow:auto';document.body.append(dialog);
  return await new Promise(resolve=>{const finish=v=>{dialog.remove();resolve(v);};cancel.onclick=()=>finish(false);dialog.oncancel=e=>{e.preventDefault();finish(false);};ok.onclick=()=>{if(!active())return finish(false);if(!scale.valueAsNumber||!scale.checkValidity()||!choices.some(x=>x.check.checked)){feedback.textContent=!scale.valueAsNumber||!scale.checkValidity()?'Escribe el ancho real de la imagen en centímetros (entre 1 y 1600). Si no lo conoces, usa el análisis IA para estimarlo.':'Selecciona al menos un contorno.';if(!scale.valueAsNumber||!scale.checkValidity()){scale.scrollIntoView({block:'center'});scale.focus();}return;}const k=scale.valueAsNumber/w;const modules=choices.filter(x=>x.check.checked).map(({r,kind})=>({type:kind.value,x:r.left*k,z:r.top*k,y:kind.value==='upper'?145:kind.value==='window'?90:0,width:(r.right-r.left)*k,depth:(r.bottom-r.top)*k,height:({upper:70,wall:250,door:210,window:110}[kind.value]||88)}));try{const success=model.applyLayout(modules,true);if(!success){feedback.textContent='No se pudieron generar módulos válidos con esta escala. Revisa las medidas o usa análisis IA.';return;}report('Propuesta 3D generada. Las alturas y tipos son estimados; verifica escala y distribución antes de fabricar.');finish(true);}catch(e){feedback.textContent='Error al construir el modelo: '+String(e?.message||e); }};dialog.showModal();});
}

function spatialReview(input){
 const modules=input.map(m=>({...m})), notes=[], fixes=[];
 const floor=new Set(['base','drawers','island','oven']), support=new Set(['base','drawers','island']);
 const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.z+a.depth,b.z+b.depth)-Math.max(a.z,b.z));
 modules.forEach((m,i)=>{if(floor.has(m.type)&&m.y>0&&m.y<=12){fixes.push('Mueble '+(i+1)+': nivelado al suelo');m.y=0;}else if(floor.has(m.type)&&m.y>12)notes.push('Mueble '+(i+1)+' elevado: comprobar apoyo.');});
 modules.forEach((m,i)=>{if(!['sink','cooktop'].includes(m.type))return;const candidates=modules.filter(b=>support.has(b.type)&&overlap(m,b)>=m.width*m.depth*.8).sort((a,b)=>overlap(m,b)-overlap(m,a));const b=candidates[0];if(!b){notes.push('Elemento '+(i+1)+' sin gabinete de apoyo identificado.');return;}const target=b.y+b.height;if(Math.abs(m.y-target)>0.5){m.y=target;fixes.push('Elemento '+(i+1)+': ajustado al mesón.');}});
 for(let i=0;i<modules.length;i++)for(let j=i+1;j<modules.length;j++){const a=modules[i],b=modules[j];if(!floor.has(a.type)||!floor.has(b.type))continue;if(overlap(a,b)>25&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>2)notes.push('Posible colisión de muebles '+(i+1)+' y '+(j+1)+'.');}
 return {modules,notes,fixes};
}

async function analysisCache(key,value){
 if(!key)return null;
 let db;
 try{
 db=await new Promise((resolve,reject)=>{const req=indexedDB.open('vm-plan-analysis',1);req.onupgradeneeded=()=>req.result.createObjectStore('results');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Cache blocked'));});
 return await new Promise((resolve,reject)=>{const tx=db.transaction('results',value===undefined?'readonly':'readwrite');const store=tx.objectStore('results');const req=value===undefined?store.get(key):store.put(value,key);tx.oncomplete=()=>resolve(req.result??null);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
 }catch{return null;}finally{db?.close();}
}

async function localVision(file,active,report){
 if(!file.type.startsWith('image/'))throw Error('IA local admite imágenes; para PDF usa reconocimiento técnico');
 const endpoint='http://127.0.0.1:11434';
 const tags=await fetch(endpoint+'/api/tags',{signal:AbortSignal.timeout(3000)});
 if(!tags.ok)throw Error('Ollama no disponible');
 const list=(await tags.json()).models||[];
 const chosen=list.find(m=>/^qwen2\.5vl:3b(?:-|$)/.test(m.name));
 if(!chosen)throw Error('Falta instalar el modelo local qwen2.5vl:3b');
 if(!active())throw Error('Análisis cancelado');
 const img=await createImageBitmap(file);const canvas=document.createElement('canvas');const s=Math.min(1,1280/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*s));canvas.height=Math.max(1,Math.round(img.height*s));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
 report('IA local: interpretando imagen en tu computador. Puede tardar varios minutos…');
 const prompt='Analyze this kitchen drawing. Return JSON only with estimated:true and modules array. Each module has type (base,upper,drawers,island,oven,microwave,sink,cooktop,fridge,shelves,glasscabinet), x,y,z,width,depth,height in centimeters and front (+z,-z,+x,-x). x,z are footprint minimum coordinates, y is elevation above floor. Infer wall runs and corners from perspective, keep actual relative positions, do not invent unseen furniture. If unclear return empty modules. All dimensions positive, coordinates nonnegative.';
 const response=await fetch(endpoint+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(240000),body:JSON.stringify({model:chosen.name,stream:false,format:'json',messages:[{role:'user',content:prompt,images:[canvas.toDataURL('image/jpeg',.9).split(',')[1]]}],options:{temperature:0,num_predict:4096}})});
 if(!response.ok)throw Error('IA local HTTP '+response.status);
 const data=JSON.parse((await response.json()).message.content);return {...data,estimated:true};
}

export async function applyPlanVision(client, file, model, active, report, localOnly=false) {
  if (!active()) return;
  if(localOnly){report('Analizando archivo localmente…');try{if(!await localPlan(file,model,active,report)&&active())report('Análisis local finalizado sin contornos confirmados. Si es un dibujo en perspectiva, usa análisis IA.');}catch(e){if(active())report('Error de análisis local: '+String(e?.message||e).slice(0,180));}return;}
  report('IA espacial: identificando paredes, perspectiva y mobiliario. Puede tardar hasta 95 segundos…');
  let failure='';
  try {
    const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    const session=await client.auth.getSession();
    const uid=session.data?.session?.user?.id;
    const key=uid?'vm-analysis-v1:'+uid+':'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''):'';
    let cached=await analysisCache(key);try{if(key&&!cached)cached=JSON.parse(sessionStorage.getItem(key)||'null');}catch{}
    const body = new FormData();
    body.set('file', file);
    let timer;let {data,error}=cached?{data:cached,error:null}:await Promise.race([client.functions.invoke('interpret-plan',{body}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Tiempo de espera de IA agotado')),95000);})]).finally(()=>clearTimeout(timer));
    if (!active()) return;
    if(error){try{data=await localVision(file,active,report);if(Array.isArray(data?.modules)&&data.modules.length)error=null;}catch(e){failure=' Respaldo local: '+String(e?.message||e).slice(0,150);}}
    if(!active())return;
    if (error) {
      const result = await error.context?.json?.().catch(() => null);
      failure=(messages[result?.code]||'Error del servidor')+' (HTTP '+(error.context?.status||'desconocido')+').'+failure; if(active())report(failure+' El modelo visible es anterior; no corresponde a un análisis confirmado del archivo actual.');
      if(active()) {try {if(!await localPlan(file,model,active,report)&&active())report(failure+' El análisis local no encontró contornos confirmados. El modelo visible es anterior; no corresponde a un análisis confirmado del archivo actual.');}catch{if(active())report('No se pudieron detectar contornos locales. El modelo visible puede pertenecer al archivo anterior.');}}
      return;
    }
    if(!Array.isArray(data?.modules)||!data.modules.length||data.modules.some(m=>!m||!['x','y','z','width','depth','height'].every(k=>Number.isFinite(m[k]))||['width','depth','height'].some(k=>m[k]<=0)))throw new Error('La IA devolvió geometría incompleta o inválida');
    const review=spatialReview(data.modules);
    if (!model.applyLayout(review.modules, data?.estimated || review.fixes.length>0)) {
      report(messages.unsupported);
      await localPlan(file,model,active,report);
      return;
    }
    if(key&&!cached){await analysisCache(key,data);try{sessionStorage.setItem(key,JSON.stringify(data));}catch{}}
    if(review.notes.length||review.fixes.length){const d=document.createElement('dialog');d.style.cssText='max-width:min(90vw,600px);max-height:75vh;overflow:auto';const h=document.createElement('h3');h.textContent='Validación espacial de la propuesta';d.append(h);for(const line of [...review.fixes,...review.notes,'Revisa esquinas y elementos faltantes comparando con el original.']){const p=document.createElement('p');p.textContent=line;d.append(p);}const undo=document.createElement('button');undo.textContent='Restaurar coordenadas de IA';undo.onclick=()=>{if(active())model.applyLayout(data.modules,data.estimated);d.close();};const ok=document.createElement('button');ok.textContent='Conservar propuesta';ok.onclick=()=>d.close();d.append(undo,ok);d.onclose=()=>d.remove();document.body.append(d);d.showModal();}
    const received=data.modules.length, accepted=model.read()?.layoutModules?.length;
    const counts=Object.entries(data.modules.reduce((a,m)=>(a[m.type]=(a[m.type]||0)+1,a),{})).map(([k,v])=>k+': '+v).join(', ');
    report((cached?'Análisis guardado recuperado para este mismo archivo: ':'IA: ')+received+' módulos recibidos; '+(Number.isInteger(accepted)?accepted+' aceptados. ':'')+counts+'. '+(data.estimated?'Medidas estimadas. ':'')+'Compara con el plano original antes de guardar.');
  } catch(e) {
    failure=String(e?.message||e).slice(0,180);
    if (active()) {report(failure+'. Intentando reconocimiento local…');try{if(!await localPlan(file,model,active,report)&&active())report(failure+'. Sin contornos confirmados. El modelo visible es anterior; no corresponde a un análisis confirmado del archivo actual.');}catch{if(active())report('No se pudo analizar el plano localmente. El modelo visible puede pertenecer al archivo anterior.');}}
  }
}
