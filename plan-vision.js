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
  const canvas=document.createElement('canvas'),s=Math.min(1,1000/Math.max(img.width,img.height));
  canvas.width=Math.round(img.width*s);canvas.height=Math.round(img.height*s);
  const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close();
  const w=canvas.width,h=canvas.height,d=ctx.getImageData(0,0,w,h).data;
  const ink=(x,y)=>{const i=(y*w+x)*4;return d[i+3]>128&&(d[i]+d[i+1]+d[i+2])/3<155;};
  const lines=(horizontal)=>{const out=[],outer=horizontal?h:w,inner=horizontal?w:h;for(let a=1;a<outer-1;a++){let start=-1,last=-1;for(let b=0;b<inner;b++){if(horizontal?ink(b,a):ink(a,b)){if(start<0)start=b;last=b;}if(start>=0&&(b-last>2||b===inner-1)){if(last-start>=inner*.035)out.push({a,start,end:last});start=-1;}}}return out.sort((a,b)=>(b.end-b.start)-(a.end-a.start)).slice(0,180);};
  const H=lines(true),V=lines(false),rects=[];
  for(let i=0;i<H.length;i++)for(let j=i+1;j<H.length;j++){const a=H[i],b=H[j],top=Math.min(a.a,b.a),bottom=Math.max(a.a,b.a),dy=bottom-top;if(dy<h*.035||dy>h*.85)continue;const left=Math.round((a.start+b.start)/2),right=Math.round((a.end+b.end)/2),dx=right-left;if(dx<w*.035||dx>w*.85||Math.abs(a.start-b.start)>5||Math.abs(a.end-b.end)>5)continue;const side=x=>V.some(v=>Math.abs(v.a-x)<=4&&v.start<=top+5&&v.end>=bottom-5);if(!side(left)||!side(right))continue;if(rects.some(r=>Math.abs(r.left-left)<7&&Math.abs(r.top-top)<7&&Math.abs(r.right-right)<7&&Math.abs(r.bottom-bottom)<7))continue;rects.push({left,right,top,bottom});}
  // Optional OpenCV contour detector; retain native detector if CDN fails.
  if(active()){
    let src,gray,binary,contours,hierarchy;
    try{
      const lib=await Promise.race([import('https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/+esm'),new Promise((_,reject)=>setTimeout(()=>reject(Error('OpenCV timeout')),8000))]);
      const cv=await Promise.race([Promise.resolve(lib.default||lib),new Promise((_,reject)=>setTimeout(()=>reject(Error('OpenCV init timeout')),8000))]);
      if(cv.Mat&&cv.imread){
        src=cv.imread(canvas);gray=new cv.Mat();binary=new cv.Mat();contours=new cv.MatVector();hierarchy=new cv.Mat();
        cv.cvtColor(src,gray,cv.COLOR_RGBA2GRAY);cv.threshold(gray,binary,0,255,cv.THRESH_BINARY_INV|cv.THRESH_OTSU);
        cv.findContours(binary,contours,hierarchy,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE);
        for(let i=0;i<Math.min(contours.size(),3000);i++){const q=contours.get(i);try{const b=cv.boundingRect(q),area=cv.contourArea(q);if(b.width<w*.025||b.height<h*.025||b.width>w*.85||b.height>h*.85||area/(b.width*b.height)<.65)continue;const r={left:b.x,right:b.x+b.width,top:b.y,bottom:b.y+b.height};if(!rects.some(t=>Math.abs(t.left-r.left)<8&&Math.abs(t.right-r.right)<8&&Math.abs(t.top-r.top)<8&&Math.abs(t.bottom-r.bottom)<8))rects.push(r);}finally{q.delete();}}
      }
    }catch{}finally{for(const m of [src,gray,binary,contours,hierarchy])m?.delete();}
  }
  if(!active()||!rects.length)return false;
  const dialog=document.createElement('dialog');const title=document.createElement('p');title.textContent='Se detectaron '+rects.length+' contornos rectangulares. Confirma los elementos detectados y su tipo; descarta textos y símbolos.';dialog.append(title);
  const preview=document.createElement('canvas');preview.width=w;preview.height=h;preview.style.cssText='width:100%;max-height:45vh;object-fit:contain';dialog.append(preview);const pc=preview.getContext('2d');
  const scale=document.createElement('input');scale.type='number';scale.min='1';scale.max='1600';scale.placeholder='Ancho real de toda la imagen (cm)';dialog.append(scale);const read=document.createElement('button');read.type='button';read.textContent='Leer medidas del plano';const detected=document.createElement('div');dialog.append(read,detected);read.onclick=async()=>{read.disabled=true;detected.textContent='Leyendo texto…';let worker;try{const lib=await import('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/+esm');worker=await lib.createWorker('eng');const result=await worker.recognize(canvas);const raw=result.data.text;detected.textContent='Texto detectado (verifica unidades y cotas): '+raw.slice(0,1500);if(!raw.trim())detected.textContent='No se encontraron medidas legibles.';}catch{detected.textContent='No se pudo cargar el lector de texto.';}finally{if(worker)await worker.terminate();read.disabled=false;}};
  const choices=rects.sort((a,b)=>((b.right-b.left)*(b.bottom-b.top))-((a.right-a.left)*(a.bottom-a.top))).slice(0,24).map((r,i)=>{const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';const kind=document.createElement('select');for(const [v,t] of [['base','Gabinete bajo'],['upper','Gabinete alto'],['island','Isla'],['appliance','Electrodoméstico'],['wall','Pared'],['door','Puerta'],['window','Ventana'],['drawers','Cajonera'],['shelves','Estantería abierta'],['glasscabinet','Gabinete de vidrio'],['oven','Estufa con horno'],['microwave','Microondas']])kind.add(new Option(t,v));const ratio=Math.max(r.right-r.left,r.bottom-r.top)/Math.max(1,Math.min(r.right-r.left,r.bottom-r.top));if(ratio>7)kind.value='wall';label.append(check,' Contorno '+(i+1)+' ',kind);dialog.append(label);return {r,check,kind};});
  const paint=()=>{pc.drawImage(canvas,0,0);pc.font='bold 14px sans-serif';choices.forEach(({r,check},i)=>{pc.strokeStyle=check.checked?'#008000':'#d06000';pc.lineWidth=2;pc.strokeRect(r.left,r.top,r.right-r.left,r.bottom-r.top);pc.fillStyle=pc.strokeStyle;pc.fillText(String(i+1),r.left+2,r.top+15);});};choices.forEach(x=>x.check.onchange=paint);paint();
  const suggest=document.createElement('button');suggest.type='button';suggest.textContent='Seleccionar propuesta automática';suggest.onclick=()=>{const accepted=[];for(const item of choices){const r=item.r;const area=(r.right-r.left)*(r.bottom-r.top);const overlap=accepted.some(t=>{const intersection=Math.max(0,Math.min(t.right,r.right)-Math.max(t.left,r.left))*Math.max(0,Math.min(t.bottom,r.bottom)-Math.max(t.top,r.top));return intersection/Math.max(1,area)>.65;});item.check.checked=!overlap;if(!overlap)accepted.push(r);}paint();};dialog.append(suggest);const ok=document.createElement('button'),cancel=document.createElement('button');ok.textContent='Generar 3D seleccionado';cancel.textContent='Cancelar';dialog.append(ok,cancel);dialog.style.cssText='max-width:min(90vw,700px);max-height:85vh;overflow:auto';document.body.append(dialog);
  return await new Promise(resolve=>{const finish=v=>{dialog.remove();resolve(v);};cancel.onclick=()=>finish(false);dialog.oncancel=e=>{e.preventDefault();finish(false);};ok.onclick=()=>{if(!active())return finish(false);if(!scale.valueAsNumber||!scale.checkValidity()||!choices.some(x=>x.check.checked)){scale.reportValidity();title.textContent='Introduce la escala y selecciona al menos un mueble.';return;}const k=scale.valueAsNumber/w;const modules=choices.filter(x=>x.check.checked).map(({r,kind})=>({type:kind.value,x:r.left*k,z:r.top*k,y:kind.value==='upper'?145:kind.value==='window'?90:0,width:(r.right-r.left)*k,depth:(r.bottom-r.top)*k,height:({upper:70,wall:250,door:210,window:110}[kind.value]||88)}));const success=model.applyLayout(modules,true);if(success)report('Propuesta 3D generada. Las alturas y tipos son estimados; verifica escala y distribución antes de fabricar.');finish(!!success);};dialog.showModal();});
}

export async function applyPlanVision(client, file, model, active, report, localOnly=false) {
  if (!active()) return;
  if(localOnly){report('Analizando archivo localmente…');try{if(!await localPlan(file,model,active,report)&&active())report('Análisis local finalizado sin contornos confirmados. Si es un dibujo en perspectiva, usa análisis IA.');}catch(e){if(active())report('Error de análisis local: '+String(e?.message||e).slice(0,180));}return;}
  report('IA espacial: identificando paredes, perspectiva y mobiliario. Puede tardar hasta 95 segundos…');
  try {
    const body = new FormData();
    body.set('file', file);
    const {data, error} = await Promise.race([client.functions.invoke('interpret-plan', {body}),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Tiempo de espera de IA agotado')),95000))]);
    if (!active()) return;
    if (error) {
      const result = await error.context?.json?.().catch(() => null);
      if (active()) report(messages[result?.code] || 'El análisis no está disponible en este momento. El plano queda como referencia.');
      if(active()) {try {if(!await localPlan(file,model,active,report)&&active())report('No se detectaron contornos confirmados. Usa el trazado manual.');}catch{if(active())report('No se pudieron detectar contornos locales. Usa el trazado manual.');}}
      return;
    }
    if (!model.applyLayout(data?.modules, data?.estimated)) {
      report(messages.unsupported);
      await localPlan(file,model,active,report);
      return;
    }
    report(data.estimated
      ? 'Modelo generado con medidas estimadas. Revisa los tamaños antes de guardarlo.'
      : 'Modelo generado. Revisa las medidas y posiciones antes de guardarlo.');
  } catch {
    if (active()) {report('Intentando reconocimiento local…');try{if(!await localPlan(file,model,active,report)&&active())report('No se identificaron muebles con suficiente claridad. Usa el trazado manual.');}catch{if(active())report('No se pudo analizar el plano localmente. Usa el trazado manual.');}}
  }
}
