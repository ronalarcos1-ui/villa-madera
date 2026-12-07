import {builtInFinishes, textureOptions, restoreMaterialLibrary, listMaterials} from './material-library.js';
import {createSurfaceRenderer} from './model-surfaces.js';
import {finishTexture} from './finish-textures.js';

const views = {
  perspective: {angle: 325, pitch: 27},
  front: {angle: 0, pitch: 0},
  side: {angle: 270, pitch: 0},
  top: {angle: 0, pitch: 90}
};

const dimensions = {
  length: [300, 120, 700],
  returnLength: [230, 120, 700],
  depth: [60, 35, 85],
  height: [220, 155, 310]
};

const sides = [
  {points: [0, 1, 2, 3], normal: [0, -1, 0]},
  {points: [4, 7, 6, 5], normal: [0, 1, 0]},
  {points: [0, 4, 5, 1], normal: [0, 0, -1]},
  {points: [3, 2, 6, 7], normal: [0, 0, 1]},
  {points: [0, 3, 7, 4], normal: [-1, 0, 0]},
  {points: [1, 5, 6, 2], normal: [1, 0, 0]}
];

const moduleTypes = {
  base:'Gabinete bajo', upper:'Gabinete alto', island:'Isla',
  sink:'Lavaplatos', cooktop:'Cubierta de cocción', appliance:'Electrodoméstico'
};
const moduleLimits = {
  x:[0,1600], z:[0,1600], y:[0,400], width:[4,1200], depth:[4,1200], height:[1,400]
};

function normalizeModules(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0,24).filter(item => item && Object.hasOwn(moduleTypes, item.type) &&
    Object.keys(moduleLimits).every(key => Number.isFinite(item[key]))).map(item => ({
      type:item.type,
      ...Object.fromEntries(Object.entries(moduleLimits).map(([key,[min,max]]) =>
        [key, Math.min(max, Math.max(min, item[key]))]))
    }));
}

export function setupKitchenModel(container) {
  let section = document.getElementById('kitchenModel');
  if (container) {
    const template = document.getElementById('kitchenModelTemplate');
    section = template.content.firstElementChild.cloneNode(true);
    container.append(section);
  }
  const canvas = section.querySelector('canvas');
  const context = canvas.getContext('2d');
  const surfaces = createSurfaceRenderer();
  const realButton = document.createElement('button');
  realButton.type = 'button';
  realButton.textContent = 'Vista 3D real';
  const realHost = document.createElement('div');
  realHost.hidden = true;
  realHost.style.cssText = 'height:clamp(320px,55vw,650px);position:relative;background:#eee8dd;border-radius:10px;overflow:hidden';
  canvas.before(realButton,realHost);
  let engine = null, realActive = false, loading = false;
  realButton.addEventListener('click', async () => {
    if (loading) return;
    if (realActive) {
      realActive=false; realHost.hidden=true; canvas.hidden=false;
      realButton.textContent='Vista 3D real'; draw(); return;
    }
    loading=true; realButton.disabled=true;
    try {
      if (!engine) {
        const T=await import('https://cdn.jsdelivr.net/npm/three@0.170.0/+esm');
        const {OrbitControls}=await import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js/+esm');
        const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
        renderer.setPixelRatio(Math.min(devicePixelRatio,2));
        renderer.shadowMap.enabled=true;
        renderer.shadowMap.type=T.PCFSoftShadowMap;
        renderer.toneMapping=T.ACESFilmicToneMapping;
        renderer.toneMappingExposure=1.05;
        const scene=new T.Scene();
        scene.background=new T.Color('#eee8dd');
        const camera=new T.PerspectiveCamera(42,1,0.1,10000);
        const orbit=new OrbitControls(camera,renderer.domElement);
        const group=new T.Group(); scene.add(group);
        scene.add(new T.HemisphereLight(0xffffff,0xb8b2aa,2.0));
        const sun=new T.DirectionalLight(0xfffaf3,2.0);
        sun.position.set(400,700,500); sun.castShadow=true;
        Object.assign(sun.shadow.camera,{left:-1800,right:1800,top:1800,bottom:-1800,far:4000});
        sun.shadow.mapSize.set(2048,2048); scene.add(sun);
        renderer.domElement.style.cssText='display:block;width:100%;height:100%;border-radius:0;touch-action:none';
        realHost.append(renderer.domElement);
        const render=()=>{if(!realActive||!realHost.clientWidth)return; const w=realHost.clientWidth,h=realHost.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);};
        orbit.addEventListener('change',render);
        new ResizeObserver(render).observe(realHost);
        engine={T,renderer,scene,camera,orbit,group,render,initialized:false};
      }
      realActive=true; realHost.hidden=false; realButton.textContent='Volver al visor clásico'; draw(); canvas.hidden=true; engine.render();
    } catch(error) {
      realActive=false; realHost.hidden=true; canvas.hidden=false;
      realButton.textContent='Reintentar vista 3D'; console.warn('Vista 3D no disponible',error);
    } finally {loading=false;realButton.disabled=false;}
  });

  const toolsBar=document.createElement('div');
  toolsBar.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
  const report=document.createElement('div');report.hidden=true;
  const plan=document.createElement('canvas');plan.hidden=true;plan.style.cssText='width:100%;height:360px;background:white';
  let lastBoxes=[];
  function action(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.width='auto';b.addEventListener('click',fn);toolsBar.append(b);return b;}
  canvas.before(toolsBar,plan,report);
  action('Plano técnico 2D',()=>{plan.hidden=!plan.hidden;draw();});
  action('Pantalla completa',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await (realActive?realHost:canvas).requestFullscreen();}catch{alert('Pantalla completa no disponible en este navegador.');}});
  action('Recorrido interior',()=>{if(!realActive||!engine){alert('Activa primero Vista 3D real.');return;}const {T,group,camera,orbit}=engine;const b=new T.Box3();for(const m of group.children){if(m.geometry.type!=='PlaneGeometry')b.expandByObject(m);}const p=b.getCenter(new T.Vector3());camera.position.set(p.x,165,b.max.z+80);orbit.target.set(p.x,145,p.z);orbit.update();engine.render();});
  action('Guardar imagen',()=>{try{if(realActive)engine.render();const a=document.createElement('a');a.download='villa-madera-vista.png';a.href=(realActive?engine.renderer.domElement:canvas).toDataURL('image/png');a.click();}catch{alert('No se pudo exportar la imagen.');}});
  const price=document.createElement('input');price.type='number';price.min='0';price.placeholder='COP por m² de tablero';price.setAttribute('aria-label','Precio por metro cuadrado de tablero');
  const summary=document.createElement('p');const table=document.createElement('div');report.append(price,summary,table);
  action('Piezas y costo estimado',()=>{report.hidden=!report.hidden;draw();});
  price.addEventListener('input',()=>renderReport());
  function rows(){return lastBoxes.filter(b=>/gabinete|puerta|zócalo/i.test(b.part||'')).map(b=>{const d=[b.w,b.h,b.d].sort((a,b)=>b-a);return {name:b.part,d,area:d[0]*d[1]/10000,solid:d[2]>4};});}
  function renderReport(){if(report.hidden)return;const all=rows(),items=all.filter(x=>!x.solid),area=items.reduce((s,x)=>s+x.area,0);summary.textContent='Tableros identificados: '+items.length+' · '+area.toFixed(2)+' m² · Costo parcial: 
    if (!realActive || !engine || !boxes.length) return;
    const {T,group,camera,orbit,render}=engine;
    for(const child of [...group.children]){group.remove(child);child.geometry.dispose();child.material.map?.dispose();child.material.dispose();}
    for(const b of boxes){
      const material=new T.MeshStandardMaterial({color:new T.Color(b.color).lerp(new T.Color('#c7bfb3'),0.12),roughness:b.material==='steel'?0.28:0.7,metalness:b.material==='steel'?0.65:0});
      const texture=finishTexture(finishes[b.material]?.texture);
      if(texture){const softened=document.createElement('canvas');softened.width=256;softened.height=256;const tc=softened.getContext('2d');tc.fillStyle='#ffffff';tc.fillRect(0,0,256,256);tc.globalAlpha=0.22;tc.drawImage(texture,0,0,256,256);material.map=new T.CanvasTexture(softened);material.map.colorSpace=T.SRGBColorSpace;material.map.anisotropy=Math.min(8,engine.renderer.capabilities.getMaxAnisotropy());}
      const mesh=new T.Mesh(new T.BoxGeometry(b.w,b.h,b.d),material);
      mesh.position.set(b.x+b.w/2,b.y+b.h/2,b.z+b.d/2);
      if(b.hinge){const dx=mesh.position.x-b.hinge.x,dz=mesh.position.z-b.hinge.z,a=b.hinge.angle;mesh.position.x=b.hinge.x+dx*Math.cos(a)-dz*Math.sin(a);mesh.position.z=b.hinge.z+dx*Math.sin(a)+dz*Math.cos(a);mesh.rotation.y=-a;}
      mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
    }
    const bounds=new T.Box3().setFromObject(group), center=bounds.getCenter(new T.Vector3()), size=bounds.getSize(new T.Vector3());
    const span=Math.max(size.x,size.y,size.z,50);
    const floor=new T.Mesh(new T.PlaneGeometry(span*3,span*3),new T.MeshStandardMaterial({color:0xc9bca9,roughness:0.95}));
    floor.rotation.x=-Math.PI/2;floor.position.set(center.x,-0.5,center.z);floor.receiveShadow=true;group.add(floor);
    if(!engine.initialized){orbit.target.copy(center);camera.position.copy(center).add(new T.Vector3(span*1.35,span*0.85,span*1.65));orbit.update();engine.initialized=true;}
    render();
  }

  const controls = Object.fromEntries([...section.querySelectorAll('[data-model]')].map(input => [input.dataset.model, input]));

  const inspect = section.querySelector('[data-inspect-part]');
  const resetView = section.querySelector('[data-reset-view]');
  const viewButtons = section.querySelectorAll('[data-view]');
  const maxPitch = Number(controls.pitch?.max || 75);
  const detail = section.querySelector('[data-finish-detail]');
  const sample = detail?.querySelector('canvas');
  const detailText = detail?.querySelector('p');
  const pieceMaterial = detail?.querySelector('[data-piece-material]');
  const pieceColor = detail?.querySelector('[data-piece-color]');
  const doorButton = detail?.querySelector('[data-door-toggle]');
  const clearPiece = detail?.querySelector('[data-piece-reset]');
  const openDoors = new Set();
  let finishes = {...builtInFinishes};
  let retired = new Set();
  let partFinishes = {};
  let layoutModules = [];
  let estimated = false;
  const layoutNote = section.querySelector('[data-layout-note]');
  const moduleEditor = section.querySelector('[data-module-editor]');
  const moduleControls = [...(moduleEditor?.querySelectorAll('[data-module-size]') ?? [])];
  let selectedModule = -1;

  for (const input of moduleControls) {
    input.addEventListener('change', () => {
      if (selectedModule < 0 || !Number.isFinite(input.valueAsNumber)) return;
      const [min,max] = moduleLimits[input.dataset.moduleSize];
      layoutModules[selectedModule][input.dataset.moduleSize] = Math.max(min, Math.min(max,input.valueAsNumber));
      draw();
    });
  }
  const manager = section.querySelector('[data-material-manager]');
  const managementList = manager?.querySelector('[data-library-material]');
  const toggleMaterial = manager?.querySelector('[data-library-toggle]');
  const newName = manager?.querySelector('[data-library-name]');
  const newTexture = manager?.querySelector('[data-library-texture]');
  const newColor = manager?.querySelector('[data-library-color]');
  const addMaterial = manager?.querySelector('[data-library-add]');
  const libraryStatus = manager?.querySelector('[data-library-status]');

  function refreshMaterialControls(selectMaterial = managementList?.value) {
    listMaterials(controls.cabinetMaterial, finishes, retired, controls.cabinetMaterial.value || 'wood');
    listMaterials(controls.counterMaterial, finishes, retired, controls.counterMaterial.value || 'quartz');
    if (pieceMaterial) listMaterials(pieceMaterial, finishes, retired, pieceMaterial.value);
    if (managementList) {
      listMaterials(managementList, finishes, retired, selectMaterial, true);
      updateManagementButton();
    }
  }

  function updateManagementButton() {
    const material = managementList.value;
    toggleMaterial.textContent = retired.has(material) ? 'Restaurar material' : 'Retirar material';
  }

  if (manager) {
    newTexture.replaceChildren(...Object.entries(textureOptions).map(([id, label]) => new Option(label, id)));
    managementList.addEventListener('change', updateManagementButton);
    toggleMaterial.addEventListener('click', () => {
      const id = managementList.value;
      if (retired.has(id)) {
        retired.delete(id);
        libraryStatus.textContent = finishes[id].name + ' volvió a la lista.';
      } else {
        retired.add(id);
        libraryStatus.textContent = finishes[id].name + ' se retiró de las opciones del diseño.';
      }
      refreshMaterialControls(id);
      draw();
    });
    addMaterial.addEventListener('click', () => {
      const name = newName.value.trim();
      if (!name) {
        libraryStatus.textContent = 'Escribe un nombre para el material.';
        newName.focus();
        return;
      }
      if (Object.keys(finishes).length - Object.keys(builtInFinishes).length >= 60) {
        libraryStatus.textContent = 'Este diseño admite hasta 60 acabados personalizados.';
        return;
      }
      const id = 'custom-' + crypto.randomUUID();
      finishes[id] = {name, color:newColor.value, texture:newTexture.value, group:'Personalizados'};
      refreshMaterialControls(id);
      newName.value = '';
      libraryStatus.textContent = name + ' se añadió. Ya puedes elegirlo en los controles de material.';
      draw();
    });
    newName.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addMaterial.click();
      }
    });
  }
  let pitch = 27;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let drag = null;
  let selected = '';
  let partNames = [];

  function selectPart(name) {
    selected = name;
    zoom = 1;
    panX = panY = 0;
    if (inspect) inspect.value = name;
    draw();
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    const part = surfaces.partAt(event.clientX-rect.left, event.clientY-rect.top);
    if (part) selectPart(part);
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, moved: false};
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX-drag.x, dy = event.clientY-drag.y;
    if (!drag.moved && Math.abs(dx)+Math.abs(dy) < 5) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, moved:true};
    if (event.shiftKey) {
      panX += dx;
      panY += dy;
    } else {
      controls.angle.value = (Number(controls.angle.value)+dx*0.55+3600)%360;
      pitch = Math.max(-10, Math.min(maxPitch, pitch+dy*0.35));
      if (controls.pitch) controls.pitch.value = pitch;
    }
    draw();
  });
  canvas.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved) pick(event);
    drag = null;
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('wheel', event => {
    if (document.activeElement !== canvas) return;
    event.preventDefault();
    zoom = Math.max(0.5, Math.min(3, zoom * (event.deltaY < 0 ? 1.12 : 0.89)));
    draw();
  }, {passive:false});

  if (pieceMaterial && pieceColor) {
    pieceMaterial.addEventListener('change', () => {
      if (!selected) return;
      partFinishes[selected] = {material:pieceMaterial.value, color:finishes[pieceMaterial.value].color};
      draw();
    });
    pieceColor.addEventListener('input', () => {
      if (!selected) return;
      partFinishes[selected] = {material:pieceMaterial.value, color:pieceColor.value};
      draw();
    });
  }
  clearPiece?.addEventListener('click', () => {
    delete partFinishes[selected];
    draw();
  });
  doorButton?.addEventListener('click', () => {
    if (!selected.startsWith('Puerta ')) return;
    if (openDoors.has(selected)) openDoors.delete(selected);
    else openDoors.add(selected);
    draw();
  });

  inspect?.addEventListener('change', () => selectPart(inspect.value));
  function setView(view) {
    controls.angle.value = view.angle;
    pitch = Math.min(maxPitch, view.pitch);
    if (controls.pitch) controls.pitch.value = pitch;
    selectPart('');
  }

  for (const button of viewButtons) {
    button.addEventListener('click', () => setView(views[button.dataset.view]));
  }
  resetView?.addEventListener('click', () => setView(views.perspective));

  function read() {
    if (section.hidden) return null;
    const model = {emptyLayout};
    for (const [name, [fallback, min, max]] of Object.entries(dimensions)) {
      const value = controls[name].valueAsNumber;
      model[name] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
    }
    for (const [name, fallback] of [['cabinetMaterial', 'wood'], ['counterMaterial', 'quartz']]) {
      model[name] = Object.hasOwn(finishes, controls[name].value) ? controls[name].value : fallback;
    }
    model.cabinetColor = controls.cabinetColor.value;
    model.counterColor = controls.counterColor.value;
    model.partFinishes = partFinishes;
    model.customMaterials = Object.fromEntries(Object.entries(finishes).filter(([id]) => id.startsWith('custom-')));
    model.retiredMaterials = [...retired];
    if (layoutModules.length) {
      model.layoutModules = layoutModules.map(module => ({...module}));
      model.layoutEstimated = estimated;
    }
    return model;
  }

  function reset(model = null) {
    emptyLayout=model?.emptyLayout===true;
    selected = '';
    if(engine) engine.initialized=false;
    layoutModules = normalizeModules(model?.layoutModules);
    estimated = model?.layoutEstimated === true;
    if (layoutNote) {
      layoutNote.textContent = estimated ? 'Medidas estimadas a partir del plano. Revísalas antes de fabricar.' : '';
      layoutNote.hidden = !layoutModules.length || !estimated;
    }
    const heading = section.querySelector('h3');
    heading.textContent = layoutModules.length ? 'Modelo 3D · Distribución del plano' : 'Modelo 3D · Cocina en L';
    for (const name of Object.keys(dimensions)) controls[name].closest('label').hidden = layoutModules.length > 0;
    ({finishes, retired} = restoreMaterialLibrary(model));
    if (libraryStatus) libraryStatus.textContent = '';
    partFinishes = Object.fromEntries(Object.entries(model?.partFinishes ?? {}).filter(([, finish]) =>
      finish && Object.hasOwn(finishes, finish.material) && /^#[0-9a-f]{6}$/i.test(finish.color)));
    openDoors.clear();
    pitch = 27;
    zoom = 1;
    panX = panY = 0;
    if (controls.pitch) controls.pitch.value = pitch;
    section.hidden = !model;
    for (const [name, [fallback]] of Object.entries(dimensions)) controls[name].value = model?.[name] ?? fallback;
    const cabinet = Object.hasOwn(finishes, model?.cabinetMaterial) ? model.cabinetMaterial : 'wood';
    const counter = Object.hasOwn(finishes, model?.counterMaterial) ? model.counterMaterial : 'quartz';
    listMaterials(controls.cabinetMaterial, finishes, retired, cabinet);
    listMaterials(controls.counterMaterial, finishes, retired, counter);
    refreshMaterialControls();
    controls.cabinetColor.value = model?.cabinetColor || finishes.wood.color;
    controls.counterColor.value = model?.counterColor || finishes.quartz.color;
    controls.angle.value = 325;
    draw();
  }

  function applyLayout(modules, inferred) {
    const normalized = normalizeModules(modules);
    if (!normalized.length) return false;
    const current = read() || {};
    reset({...current, emptyLayout:false, partFinishes:{}, layoutModules:normalized, layoutEstimated:inferred === true});
    return true;
  }


  const manual=document.createElement('div');manual.style.cssText='padding:10px;background:white;border-radius:8px';
  const type=document.createElement('select');for(const [id,name] of Object.entries(moduleTypes))type.add(new Option(name,id));
  const fields={};for(const [key,label,value] of [['x','Posición X',0],['z','Posición Z',0],['y','Elevación',0],['width','Ancho',60],['depth','Fondo',60],['height','Alto',88]]){const l=document.createElement('label');l.textContent=label+' (cm)';const i=document.createElement('input');i.type='number';i.min=moduleLimits[key][0];i.max=moduleLimits[key][1];i.value=value;i.step='any';l.append(i);fields[key]=i;manual.append(l);}
  const heading=document.createElement('h4');heading.textContent='Agregar módulos personalizados';manual.prepend(heading,type);
  const add=document.createElement('button');add.type='button';add.textContent='Agregar mueble';manual.append(add);
  const remove=document.createElement('button');remove.type='button';remove.textContent='Eliminar módulo seleccionado';manual.append(remove);
  const msg=document.createElement('p');manual.append(msg);section.append(manual);
  add.onclick=()=>{if(layoutModules.length>=24){msg.textContent='Máximo 24 módulos.';return;}const item={type:type.value,...Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,i.valueAsNumber]))};if(!normalizeModules([item]).length||Object.values(fields).some(i=>!i.checkValidity())){msg.textContent='Revisa las medidas.';return;}applyLayout([...layoutModules,item],true);msg.textContent='Mueble agregado.';};
  remove.onclick=()=>{if(selectedModule<0){msg.textContent='Selecciona un módulo en la lista de piezas.';return;}const next=layoutModules.filter((_,i)=>i!==selectedModule);if(next.length)applyLayout(next,true);else startEmpty();msg.textContent='Módulo eliminado.';};
  let emptyLayout=false;
  function startEmpty(){reset({});emptyLayout=true;layoutModules=[];section.querySelector('h3').textContent='Modelo personalizado · agrega muebles';draw();}

  function activate() {
    if (section.hidden) {
      section.hidden = false;
      draw();
    }
  }

  function draw() {
    const model = read();
    if (!model || !context) return;
    const width = realActive ? realHost.clientWidth : canvas.clientWidth;
    const height = realActive ? realHost.clientHeight : canvas.clientHeight;
    if (!width || !height) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    const angle = Number(controls.angle.value) % 360;
    for (const button of viewButtons) {
      const view = views[button.dataset.view];
      button.setAttribute('aria-pressed', String(angle === view.angle && pitch === view.pitch));
    }
    const yaw = angle * Math.PI / 180;
    const elevation = pitch*Math.PI/180;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const tilt = Math.sin(elevation), lift = Math.cos(elevation);
    const project = ([x, y, z]) => [
      x * cos - z * sin,
      -y * lift + (x * sin + z * cos) * tilt,
      y * tilt + (x * sin + z * cos) * lift
    ];
    const realBoxes = [];
    const faces = [];
    const vertices = [];
    const pieces = new Map();

    function box(x, y, z, w, h, d, color, material, part, hinge) {
      const customized = Object.hasOwn(partFinishes, part) ? partFinishes[part] : null;
      if (customized) ({color, material} = customized);
      if(w>0&&h>0&&d>0) realBoxes.push({x,y,z,w,h,d,color,material,hinge,part});
      const rotate = ([px,py,pz]) => hinge ? [
        px*Math.cos(hinge.angle) - pz*Math.sin(hinge.angle), py,
        px*Math.sin(hinge.angle) + pz*Math.cos(hinge.angle)
      ] : [px,py,pz];
      const corners = [
        [x,y,z], [x+w,y,z], [x+w,y,z+d], [x,y,z+d],
        [x,y+h,z], [x+w,y+h,z], [x+w,y+h,z+d], [x,y+h,z+d]
      ].map(point => {
        if (!hinge) return project(point);
        const [rx, ry, rz] = rotate([point[0]-hinge.x, point[1], point[2]-hinge.z]);
        return project([rx+hinge.x, ry, rz+hinge.z]);
      });
      vertices.push(...corners);
      pieces.set(part, {corners:[...(pieces.get(part)?.corners ?? []), ...corners], color, material});
      for (const {points, normal} of sides) {
        const facing = rotate(normal);
        if (project(facing)[2] <= 1e-8) continue;
        const face = points.map(i => corners[i]);
        faces.push({points: face, color, texture: finishes[material].texture, part, overhead: y >= upperBottom});
      }
    }

    const {length, returnLength, depth, height: totalHeight} = model;

    const upperDepth = depth * 0.55;
    const lowerHeight = 88;
    const upperBottom = Math.max(116, totalHeight - 72);
    const moduleNames = new Map();
    if (emptyLayout && !layoutModules.length) {
      lastBoxes=[]; context.clearRect(0,0,width,height); context.fillStyle='#554';context.font='16px system-ui';context.fillText('Agrega muebles para construir tu plano',15,35); if(engine){for(const child of [...engine.group.children]){engine.group.remove(child);child.geometry.dispose();child.material.map?.dispose();child.material.dispose();}engine.render();} return;
    }
    if (layoutModules.length) {
      for (const [index, item] of layoutModules.entries()) {
        const {x,y,z,width,height,depth,type} = item;
        const name = moduleTypes[type] + ' ' + (index+1);
        moduleNames.set(name, index);
        const fixture = {sink:'steel', cooktop:'glass', appliance:'steel'}[type];
        if (fixture) {
          box(x,y,z,width,height,depth,finishes[fixture].color,fixture,name);
          continue;
        }
        const top = type !== 'upper';
        const bodyHeight = top ? Math.max(1,height-3) : height;
        box(x,y,z,width,bodyHeight,depth,model.cabinetColor,model.cabinetMaterial,name);
        if (top && height > 3) {
          const counter = 'Mesón · ' + name;
          moduleNames.set(counter,index);
          box(x-1,y+bodyHeight,z-1,width+2,3,depth+2,model.counterColor,model.counterMaterial,counter);
        }
      }
    } else {
      box(0, 0, 0, length, 7, depth-5, '#4e3c2e', model.cabinetMaterial, 'Zócalo principal');
      box(length-depth+5, 0, depth-5, depth-5, 7, returnLength-depth+5, '#4e3c2e', model.cabinetMaterial, 'Zócalo de retorno');
      function cabinet(x, y, z, w, h, d, returned, part, openTop = false) {
        const panel = 2;
        const pieces = [[x,y,z,w,panel,d], [x,y+h*0.48,z,w,panel,d]];
        if (!openTop) pieces.push([x,y+h-panel,z,w,panel,d]);
        if (returned) {
          pieces.push([x+w-panel,y,z,panel,h,d], [x,y,z,w,h,panel], [x,y,z+d-panel,w,h,panel]);
        } else {
          pieces.push([x,y,z,w,h,panel], [x,y,z,panel,h,d], [x+w-panel,y,z,panel,h,d]);
        }
        for (const dimensions of pieces) box(...dimensions, model.cabinetColor, model.cabinetMaterial, part);
      }

      cabinet(0, 7, 0, length, lowerHeight-7, depth, false, 'Gabinete bajo principal', true);
      cabinet(length-depth, 7, depth, depth, lowerHeight-7, returnLength-depth, true, 'Gabinete bajo de retorno');
      function surround(x, y, z, width, thickness, depth, opening, color, material, part) {
        const {left, right, front, back} = opening;
        box(x, y, z, left-x, thickness, depth, color, material, part);
        box(right, y, z, x+width-right, thickness, depth, color, material, part);
        box(left, y, z, right-left, thickness, back-z, color, material, part);
        box(left, y, front, right-left, thickness, z+depth-front, color, material, part);
      }

      const sinkWidth = Math.min(52, (length-depth)*0.58);
      const sinkX = (length-depth-sinkWidth)*0.48;
      const sinkZ = 8;
      const sinkDepth = depth-15;
      const sinkCutout = {left:sinkX, right:sinkX+sinkWidth, back:sinkZ, front:sinkZ+sinkDepth};
      const rim = 1.5;
      const bowl = {left:sinkCutout.left+rim, right:sinkCutout.right-rim,
        back:sinkCutout.back+rim, front:sinkCutout.front-rim};
      const counterTop = lowerHeight+4;
      const bottom = lowerHeight-11;

      // The slab has a true opening. The basin sits inside it instead of on a second slab.
      surround(0, lowerHeight, 0, length, 4, depth+2, sinkCutout,
        model.counterColor, model.counterMaterial, 'Mesón principal');
      box(length-depth-2, lowerHeight, depth+2, depth+2, 4, returnLength-depth-2,
        model.counterColor, model.counterMaterial, 'Mesón de retorno');

      surround(sinkX, bottom, sinkZ, sinkWidth, counterTop+0.5-bottom, sinkDepth, bowl,
        '#a3a9a6', 'steel', 'Lavaplatos');
      box(bowl.left, bottom, bowl.back, bowl.right-bowl.left, 1, bowl.front-bowl.back,
        '#535e60', 'steel', 'Interior del lavaplatos');
      const faucetX = sinkX+sinkWidth/2;
      box(faucetX, counterTop, 4, 2.2, 22, 2.2, '#b4bbba', 'steel', 'Grifo');
      box(faucetX, counterTop+21, 6.2, 2.2, 2.2, 12, '#b4bbba', 'steel', 'Salida del grifo');

      const cookLength = Math.min(56, returnLength-depth-8);
      const cookZ = (returnLength+depth-cookLength)/2;
      const cookWidth = depth-9;
      box(length-depth+4, 92, cookZ, cookWidth, 1.6, cookLength, '#252929', 'glass', 'Cubierta de cocción');
      for (let row = 0; row < 2; row++) {
        for (let column = 0; column < 2; column++) {
          box(length-depth+6 + row*cookWidth/2, 93.6, cookZ+2+column*cookLength/2,
            cookWidth/2-4, 0.7, cookLength/2-4, '#464846', 'glass',
            'Zona de cocción ' + (row*2+column+1));
        }
      }

      function fronts(run, start, baseY, doorHeight, at, returned) {
        const count = Math.max(1, Math.round(run / 52));
        const unit = run / count;
        for (let i = 0; i < count; i++) {
          const position = start + i * unit + 1;
          const panelY = baseY + 3;
          const part = 'Puerta ' + (baseY > lowerHeight ? 'alta' : 'baja') +
            (returned ? ' de retorno ' : ' principal ') + (i+1);
          const handle = 'Tirador · ' + part.toLowerCase();
          const hinge = openDoors.has(part) ? {
            x: returned ? at : position,
            z: returned ? position : at,
            angle: Math.PI*0.44
          } : null;
          if (returned) {
            box(at-2, panelY, position, 2, doorHeight, unit-2, model.cabinetColor, model.cabinetMaterial, part, hinge);
            box(at-4, panelY+doorHeight*0.68, position+7, 2.2, 2.5, 11, finishes.hardware.color, 'hardware', handle, hinge);
          } else {
            box(position, panelY, at, unit-2, doorHeight, 2, model.cabinetColor, model.cabinetMaterial, part, hinge);
            box(position+7, panelY+doorHeight*0.68, at+2, 11, 2.5, 2.2, finishes.hardware.color, 'hardware', handle, hinge);
          }
        }
      }

      fronts(length-depth, 0, 4, 76, depth, false);
      fronts(returnLength-depth, depth, 4, 76, length-depth, true);
      const upperHeight = totalHeight - upperBottom;
      cabinet(0, upperBottom, 0, length, upperHeight, upperDepth, false, 'Gabinete alto principal');
      cabinet(length-upperDepth, upperBottom, upperDepth, upperDepth, upperHeight, returnLength-upperDepth, true, 'Gabinete alto de retorno');
      fronts(length-upperDepth, 0, upperBottom, upperHeight-6, upperDepth, false);
      fronts(returnLength-upperDepth, upperDepth, upperBottom, upperHeight-6, length-upperDepth, true);

    }

    lastBoxes=realBoxes; renderPlan(); renderReport();
    updateReal(realBoxes);
    const options = [...pieces.keys()];
    if (!pieces.has(selected)) selected = '';
    if (inspect && (options.length !== partNames.length || options.some((name, i) => name !== partNames[i]))) {
      inspect.replaceChildren(new Option('Vista completa', ''), ...options.map(name => new Option(name, name)));
      partNames = options;
    }
    if (inspect) inspect.value = selected;
    const target = pieces.get(selected);
    const bounds = points => ({
      left: Math.min(...points.map(p => p[0])), right: Math.max(...points.map(p => p[0])),
      top: Math.min(...points.map(p => p[1])), bottom: Math.max(...points.map(p => p[1]))
    });
    const fit = ({left,right,top,bottom}) => Math.min((width-38)/(right-left), (height-38)/(bottom-top));
    const complete = bounds(vertices);
    const frame = target ? bounds(target.corners) : complete;
    const overviewScale = fit(complete);
    const scale = zoom * (target ? Math.min(Math.max(fit(frame)*0.85, overviewScale*1.45), overviewScale*5) : overviewScale);
    const point = ([x,y,z]) => [
      width/2+panX+(x-(frame.left+frame.right)/2)*scale,
      height/2+panY+(y-(frame.top+frame.bottom)/2)*scale,
      z
    ];

    const background = context.createLinearGradient(0,0,0,height);
    background.addColorStop(0, '#faf7f1');
    background.addColorStop(1, '#e7ded0');
    context.fillStyle = background;
    context.fillRect(0,0,width,height);
    if (!target && pitch < 80) {
      context.save();
      context.translate(width/2,height*0.86);
      context.scale(width*0.32,height*0.095);
      const shadow = context.createRadialGradient(0,0,0,0,0,1);
      shadow.addColorStop(0,'#49371d46');
      shadow.addColorStop(1,'#49371d00');
      context.fillStyle = shadow;
      context.fillRect(-1,-1,2,2);
      context.restore();
    }

    const inspectingWorktop = /lavaplatos|grifo|mesón|cocción/i.test(selected);
    const visibleFaces = inspectingWorktop ? faces.filter(face => !face.overhead) : faces;
    surfaces.draw(context, visibleFaces.map(face => ({...face, points: face.points.map(point)})), width, height, selected);
    if (detail && sample && detailText) {
      detail.hidden = !target;
      selectedModule = moduleNames.get(selected) ?? -1;
      if (moduleEditor) {
        moduleEditor.hidden = selectedModule < 0;
        if (selectedModule >= 0) {
          for (const input of moduleControls) {
            if (document.activeElement !== input) input.value = layoutModules[selectedModule][input.dataset.moduleSize];
          }
        }
      }
      if (target) {
        const finish = finishes[target.material];
        detailText.textContent = selected + ' · ' + finish.name;
        if (pieceMaterial && pieceMaterial.value !== target.material) {
          listMaterials(pieceMaterial, finishes, retired, target.material);
        }
        if (pieceColor) pieceColor.value = target.color;
        if (clearPiece) clearPiece.disabled = !Object.hasOwn(partFinishes, selected);
        if (doorButton) {
          const open = openDoors.has(selected);
          doorButton.hidden = !selected.startsWith('Puerta ');
          doorButton.textContent = open ? 'Cerrar puerta' : 'Abrir puerta';
          doorButton.setAttribute('aria-pressed', String(open));
        }
        const swatch = sample.getContext('2d');
        swatch.fillStyle = target.color;
        swatch.fillRect(0,0,sample.width,sample.height);
        const texture = finishTexture(finish.texture);
        if (texture) swatch.drawImage(texture,0,0,sample.width,sample.height);
      }
    }
  }

  section.addEventListener('input', event => {
    const name = event.target.dataset.model;
    if (!name) return;
    if (name === 'pitch') pitch = Number(event.target.value);
    if (name === 'cabinetMaterial' || name === 'counterMaterial') {
      const colorControl = name === 'cabinetMaterial' ? controls.cabinetColor : controls.counterColor;
      colorControl.value = finishes[event.target.value].color;
      refreshMaterialControls();
    }
    draw();
  });
  refreshMaterialControls();
  new ResizeObserver(draw).observe(canvas);
  return {read, reset, activate, applyLayout, startEmpty};
}
+Math.round(area*Math.max(0,Number(price.value)||0)).toLocaleString('es-CO')+' COP. No incluye herrajes, desperdicio, mano de obra ni módulos macizos sin despiece. Verificar antes de fabricar.';table.replaceChildren();for(const x of all){const p=document.createElement('p');p.textContent=x.name+' · '+x.d.map(v=>v.toFixed(1)).join(' × ')+' cm'+(x.solid?' · módulo sin despiece':'');table.append(p);}}
  action('Exportar piezas CSV',()=>{const csv=['Pieza;Largo cm;Ancho cm;Espesor cm;Estado',...rows().map(x=>[x.name,...x.d.map(v=>v.toFixed(2)),x.solid?'Modulo sin despiece':'Tablero estimado'].join(';'))].join('\n');const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='villa-madera-piezas.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});
  function renderPlan(){if(plan.hidden||!lastBoxes.length)return;const w=plan.clientWidth,h=plan.clientHeight;if(!w||!h)return;plan.width=w*2;plan.height=h*2;const ctx=plan.getContext('2d');ctx.scale(2,2);const minX=Math.min(...lastBoxes.map(b=>b.x)),minZ=Math.min(...lastBoxes.map(b=>b.z)),maxX=Math.max(...lastBoxes.map(b=>b.x+b.w)),maxZ=Math.max(...lastBoxes.map(b=>b.z+b.d));const s=Math.min((w-70)/Math.max(1,maxX-minX),(h-70)/Math.max(1,maxZ-minZ));if(s<=0)return;ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.font='11px system-ui';for(const b of [...lastBoxes].sort((a,b)=>a.y-b.y)){const x=35+(b.x-minX)*s,z=35+(b.z-minZ)*s;ctx.fillStyle=b.color;ctx.globalAlpha=b.y>110?.35:.85;ctx.fillRect(x,z,b.w*s,b.d*s);ctx.globalAlpha=1;ctx.strokeStyle='#594c3c';ctx.strokeRect(x,z,b.w*s,b.d*s);}ctx.fillStyle='#222';ctx.fillText((maxX-minX).toFixed(1)+' cm',35,20);ctx.fillText((maxZ-minZ).toFixed(1)+' cm',35,h-12);ctx.fillText('Vista superior · dimensiones exteriores del modelo',Math.max(5,w-290),h-12);}

  function updateReal(boxes) {
    if (!realActive || !engine || !boxes.length) return;
    const {T,group,camera,orbit,render}=engine;
    for(const child of [...group.children]){group.remove(child);child.geometry.dispose();child.material.map?.dispose();child.material.dispose();}
    for(const b of boxes){
      const material=new T.MeshStandardMaterial({color:b.color,roughness:b.material==='steel'?0.28:0.7,metalness:b.material==='steel'?0.65:0});
      const texture=finishTexture(finishes[b.material]?.texture);
      if(texture){material.map=new T.CanvasTexture(texture);material.map.colorSpace=T.SRGBColorSpace;}
      const mesh=new T.Mesh(new T.BoxGeometry(b.w,b.h,b.d),material);
      mesh.position.set(b.x+b.w/2,b.y+b.h/2,b.z+b.d/2);
      if(b.hinge){const dx=mesh.position.x-b.hinge.x,dz=mesh.position.z-b.hinge.z,a=b.hinge.angle;mesh.position.x=b.hinge.x+dx*Math.cos(a)-dz*Math.sin(a);mesh.position.z=b.hinge.z+dx*Math.sin(a)+dz*Math.cos(a);mesh.rotation.y=-a;}
      mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
    }
    const bounds=new T.Box3().setFromObject(group), center=bounds.getCenter(new T.Vector3()), size=bounds.getSize(new T.Vector3());
    const span=Math.max(size.x,size.y,size.z,50);
    const floor=new T.Mesh(new T.PlaneGeometry(span*3,span*3),new T.MeshStandardMaterial({color:0xc9bca9,roughness:0.95}));
    floor.rotation.x=-Math.PI/2;floor.position.set(center.x,-0.5,center.z);floor.receiveShadow=true;group.add(floor);
    if(!engine.initialized){orbit.target.copy(center);camera.position.copy(center).add(new T.Vector3(span*1.4,span*1.05,span*1.5));orbit.update();engine.initialized=true;}
    render();
  }

  const controls = Object.fromEntries([...section.querySelectorAll('[data-model]')].map(input => [input.dataset.model, input]));

  const inspect = section.querySelector('[data-inspect-part]');
  const resetView = section.querySelector('[data-reset-view]');
  const viewButtons = section.querySelectorAll('[data-view]');
  const maxPitch = Number(controls.pitch?.max || 75);
  const detail = section.querySelector('[data-finish-detail]');
  const sample = detail?.querySelector('canvas');
  const detailText = detail?.querySelector('p');
  const pieceMaterial = detail?.querySelector('[data-piece-material]');
  const pieceColor = detail?.querySelector('[data-piece-color]');
  const doorButton = detail?.querySelector('[data-door-toggle]');
  const clearPiece = detail?.querySelector('[data-piece-reset]');
  const openDoors = new Set();
  let finishes = {...builtInFinishes};
  let retired = new Set();
  let partFinishes = {};
  let layoutModules = [];
  let estimated = false;
  const layoutNote = section.querySelector('[data-layout-note]');
  const moduleEditor = section.querySelector('[data-module-editor]');
  const moduleControls = [...(moduleEditor?.querySelectorAll('[data-module-size]') ?? [])];
  let selectedModule = -1;

  for (const input of moduleControls) {
    input.addEventListener('change', () => {
      if (selectedModule < 0 || !Number.isFinite(input.valueAsNumber)) return;
      const [min,max] = moduleLimits[input.dataset.moduleSize];
      layoutModules[selectedModule][input.dataset.moduleSize] = Math.max(min, Math.min(max,input.valueAsNumber));
      draw();
    });
  }
  const manager = section.querySelector('[data-material-manager]');
  const managementList = manager?.querySelector('[data-library-material]');
  const toggleMaterial = manager?.querySelector('[data-library-toggle]');
  const newName = manager?.querySelector('[data-library-name]');
  const newTexture = manager?.querySelector('[data-library-texture]');
  const newColor = manager?.querySelector('[data-library-color]');
  const addMaterial = manager?.querySelector('[data-library-add]');
  const libraryStatus = manager?.querySelector('[data-library-status]');

  function refreshMaterialControls(selectMaterial = managementList?.value) {
    listMaterials(controls.cabinetMaterial, finishes, retired, controls.cabinetMaterial.value || 'wood');
    listMaterials(controls.counterMaterial, finishes, retired, controls.counterMaterial.value || 'quartz');
    if (pieceMaterial) listMaterials(pieceMaterial, finishes, retired, pieceMaterial.value);
    if (managementList) {
      listMaterials(managementList, finishes, retired, selectMaterial, true);
      updateManagementButton();
    }
  }

  function updateManagementButton() {
    const material = managementList.value;
    toggleMaterial.textContent = retired.has(material) ? 'Restaurar material' : 'Retirar material';
  }

  if (manager) {
    newTexture.replaceChildren(...Object.entries(textureOptions).map(([id, label]) => new Option(label, id)));
    managementList.addEventListener('change', updateManagementButton);
    toggleMaterial.addEventListener('click', () => {
      const id = managementList.value;
      if (retired.has(id)) {
        retired.delete(id);
        libraryStatus.textContent = finishes[id].name + ' volvió a la lista.';
      } else {
        retired.add(id);
        libraryStatus.textContent = finishes[id].name + ' se retiró de las opciones del diseño.';
      }
      refreshMaterialControls(id);
      draw();
    });
    addMaterial.addEventListener('click', () => {
      const name = newName.value.trim();
      if (!name) {
        libraryStatus.textContent = 'Escribe un nombre para el material.';
        newName.focus();
        return;
      }
      if (Object.keys(finishes).length - Object.keys(builtInFinishes).length >= 60) {
        libraryStatus.textContent = 'Este diseño admite hasta 60 acabados personalizados.';
        return;
      }
      const id = 'custom-' + crypto.randomUUID();
      finishes[id] = {name, color:newColor.value, texture:newTexture.value, group:'Personalizados'};
      refreshMaterialControls(id);
      newName.value = '';
      libraryStatus.textContent = name + ' se añadió. Ya puedes elegirlo en los controles de material.';
      draw();
    });
    newName.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addMaterial.click();
      }
    });
  }
  let pitch = 27;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let drag = null;
  let selected = '';
  let partNames = [];

  function selectPart(name) {
    selected = name;
    zoom = 1;
    panX = panY = 0;
    if (inspect) inspect.value = name;
    draw();
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    const part = surfaces.partAt(event.clientX-rect.left, event.clientY-rect.top);
    if (part) selectPart(part);
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, moved: false};
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX-drag.x, dy = event.clientY-drag.y;
    if (!drag.moved && Math.abs(dx)+Math.abs(dy) < 5) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, moved:true};
    if (event.shiftKey) {
      panX += dx;
      panY += dy;
    } else {
      controls.angle.value = (Number(controls.angle.value)+dx*0.55+3600)%360;
      pitch = Math.max(-10, Math.min(maxPitch, pitch+dy*0.35));
      if (controls.pitch) controls.pitch.value = pitch;
    }
    draw();
  });
  canvas.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved) pick(event);
    drag = null;
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('wheel', event => {
    if (document.activeElement !== canvas) return;
    event.preventDefault();
    zoom = Math.max(0.5, Math.min(3, zoom * (event.deltaY < 0 ? 1.12 : 0.89)));
    draw();
  }, {passive:false});

  if (pieceMaterial && pieceColor) {
    pieceMaterial.addEventListener('change', () => {
      if (!selected) return;
      partFinishes[selected] = {material:pieceMaterial.value, color:finishes[pieceMaterial.value].color};
      draw();
    });
    pieceColor.addEventListener('input', () => {
      if (!selected) return;
      partFinishes[selected] = {material:pieceMaterial.value, color:pieceColor.value};
      draw();
    });
  }
  clearPiece?.addEventListener('click', () => {
    delete partFinishes[selected];
    draw();
  });
  doorButton?.addEventListener('click', () => {
    if (!selected.startsWith('Puerta ')) return;
    if (openDoors.has(selected)) openDoors.delete(selected);
    else openDoors.add(selected);
    draw();
  });

  inspect?.addEventListener('change', () => selectPart(inspect.value));
  function setView(view) {
    controls.angle.value = view.angle;
    pitch = Math.min(maxPitch, view.pitch);
    if (controls.pitch) controls.pitch.value = pitch;
    selectPart('');
  }

  for (const button of viewButtons) {
    button.addEventListener('click', () => setView(views[button.dataset.view]));
  }
  resetView?.addEventListener('click', () => setView(views.perspective));

  function read() {
    if (section.hidden) return null;
    const model = {};
    for (const [name, [fallback, min, max]] of Object.entries(dimensions)) {
      const value = controls[name].valueAsNumber;
      model[name] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
    }
    for (const [name, fallback] of [['cabinetMaterial', 'wood'], ['counterMaterial', 'quartz']]) {
      model[name] = Object.hasOwn(finishes, controls[name].value) ? controls[name].value : fallback;
    }
    model.cabinetColor = controls.cabinetColor.value;
    model.counterColor = controls.counterColor.value;
    model.partFinishes = partFinishes;
    model.customMaterials = Object.fromEntries(Object.entries(finishes).filter(([id]) => id.startsWith('custom-')));
    model.retiredMaterials = [...retired];
    if (layoutModules.length) {
      model.layoutModules = layoutModules.map(module => ({...module}));
      model.layoutEstimated = estimated;
    }
    return model;
  }

  function reset(model = null) {
    selected = '';
    if(engine) engine.initialized=false;
    layoutModules = normalizeModules(model?.layoutModules);
    estimated = model?.layoutEstimated === true;
    if (layoutNote) {
      layoutNote.textContent = estimated ? 'Medidas estimadas a partir del plano. Revísalas antes de fabricar.' : '';
      layoutNote.hidden = !layoutModules.length || !estimated;
    }
    const heading = section.querySelector('h3');
    heading.textContent = layoutModules.length ? 'Modelo 3D · Distribución del plano' : 'Modelo 3D · Cocina en L';
    for (const name of Object.keys(dimensions)) controls[name].closest('label').hidden = layoutModules.length > 0;
    ({finishes, retired} = restoreMaterialLibrary(model));
    if (libraryStatus) libraryStatus.textContent = '';
    partFinishes = Object.fromEntries(Object.entries(model?.partFinishes ?? {}).filter(([, finish]) =>
      finish && Object.hasOwn(finishes, finish.material) && /^#[0-9a-f]{6}$/i.test(finish.color)));
    openDoors.clear();
    pitch = 27;
    zoom = 1;
    panX = panY = 0;
    if (controls.pitch) controls.pitch.value = pitch;
    section.hidden = !model;
    for (const [name, [fallback]] of Object.entries(dimensions)) controls[name].value = model?.[name] ?? fallback;
    const cabinet = Object.hasOwn(finishes, model?.cabinetMaterial) ? model.cabinetMaterial : 'wood';
    const counter = Object.hasOwn(finishes, model?.counterMaterial) ? model.counterMaterial : 'quartz';
    listMaterials(controls.cabinetMaterial, finishes, retired, cabinet);
    listMaterials(controls.counterMaterial, finishes, retired, counter);
    refreshMaterialControls();
    controls.cabinetColor.value = model?.cabinetColor || finishes.wood.color;
    controls.counterColor.value = model?.counterColor || finishes.quartz.color;
    controls.angle.value = 325;
    draw();
  }

  function applyLayout(modules, inferred) {
    const normalized = normalizeModules(modules);
    if (!normalized.length) return false;
    const current = read() || {};
    reset({...current, partFinishes:{}, layoutModules:normalized, layoutEstimated:inferred === true});
    return true;
  }

  function activate() {
    if (section.hidden) {
      section.hidden = false;
      draw();
    }
  }

  function draw() {
    const model = read();
    if (!model || !context) return;
    const width = realActive ? realHost.clientWidth : canvas.clientWidth;
    const height = realActive ? realHost.clientHeight : canvas.clientHeight;
    if (!width || !height) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    const angle = Number(controls.angle.value) % 360;
    for (const button of viewButtons) {
      const view = views[button.dataset.view];
      button.setAttribute('aria-pressed', String(angle === view.angle && pitch === view.pitch));
    }
    const yaw = angle * Math.PI / 180;
    const elevation = pitch*Math.PI/180;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const tilt = Math.sin(elevation), lift = Math.cos(elevation);
    const project = ([x, y, z]) => [
      x * cos - z * sin,
      -y * lift + (x * sin + z * cos) * tilt,
      y * tilt + (x * sin + z * cos) * lift
    ];
    const realBoxes = [];
    const faces = [];
    const vertices = [];
    const pieces = new Map();

    function box(x, y, z, w, h, d, color, material, part, hinge) {
      const customized = Object.hasOwn(partFinishes, part) ? partFinishes[part] : null;
      if (customized) ({color, material} = customized);
      if(w>0&&h>0&&d>0) realBoxes.push({x,y,z,w,h,d,color,material,hinge});
      const rotate = ([px,py,pz]) => hinge ? [
        px*Math.cos(hinge.angle) - pz*Math.sin(hinge.angle), py,
        px*Math.sin(hinge.angle) + pz*Math.cos(hinge.angle)
      ] : [px,py,pz];
      const corners = [
        [x,y,z], [x+w,y,z], [x+w,y,z+d], [x,y,z+d],
        [x,y+h,z], [x+w,y+h,z], [x+w,y+h,z+d], [x,y+h,z+d]
      ].map(point => {
        if (!hinge) return project(point);
        const [rx, ry, rz] = rotate([point[0]-hinge.x, point[1], point[2]-hinge.z]);
        return project([rx+hinge.x, ry, rz+hinge.z]);
      });
      vertices.push(...corners);
      pieces.set(part, {corners:[...(pieces.get(part)?.corners ?? []), ...corners], color, material});
      for (const {points, normal} of sides) {
        const facing = rotate(normal);
        if (project(facing)[2] <= 1e-8) continue;
        const face = points.map(i => corners[i]);
        faces.push({points: face, color, texture: finishes[material].texture, part, overhead: y >= upperBottom});
      }
    }

    const {length, returnLength, depth, height: totalHeight} = model;

    const upperDepth = depth * 0.55;
    const lowerHeight = 88;
    const upperBottom = Math.max(116, totalHeight - 72);
    const moduleNames = new Map();
    if (layoutModules.length) {
      for (const [index, item] of layoutModules.entries()) {
        const {x,y,z,width,height,depth,type} = item;
        const name = moduleTypes[type] + ' ' + (index+1);
        moduleNames.set(name, index);
        const fixture = {sink:'steel', cooktop:'glass', appliance:'steel'}[type];
        if (fixture) {
          box(x,y,z,width,height,depth,finishes[fixture].color,fixture,name);
          continue;
        }
        const top = type !== 'upper';
        const bodyHeight = top ? Math.max(1,height-3) : height;
        box(x,y,z,width,bodyHeight,depth,model.cabinetColor,model.cabinetMaterial,name);
        if (top && height > 3) {
          const counter = 'Mesón · ' + name;
          moduleNames.set(counter,index);
          box(x-1,y+bodyHeight,z-1,width+2,3,depth+2,model.counterColor,model.counterMaterial,counter);
        }
      }
    } else {
      box(0, 0, 0, length, 7, depth-5, '#4e3c2e', model.cabinetMaterial, 'Zócalo principal');
      box(length-depth+5, 0, depth-5, depth-5, 7, returnLength-depth+5, '#4e3c2e', model.cabinetMaterial, 'Zócalo de retorno');
      function cabinet(x, y, z, w, h, d, returned, part, openTop = false) {
        const panel = 2;
        const pieces = [[x,y,z,w,panel,d], [x,y+h*0.48,z,w,panel,d]];
        if (!openTop) pieces.push([x,y+h-panel,z,w,panel,d]);
        if (returned) {
          pieces.push([x+w-panel,y,z,panel,h,d], [x,y,z,w,h,panel], [x,y,z+d-panel,w,h,panel]);
        } else {
          pieces.push([x,y,z,w,h,panel], [x,y,z,panel,h,d], [x+w-panel,y,z,panel,h,d]);
        }
        for (const dimensions of pieces) box(...dimensions, model.cabinetColor, model.cabinetMaterial, part);
      }

      cabinet(0, 7, 0, length, lowerHeight-7, depth, false, 'Gabinete bajo principal', true);
      cabinet(length-depth, 7, depth, depth, lowerHeight-7, returnLength-depth, true, 'Gabinete bajo de retorno');
      function surround(x, y, z, width, thickness, depth, opening, color, material, part) {
        const {left, right, front, back} = opening;
        box(x, y, z, left-x, thickness, depth, color, material, part);
        box(right, y, z, x+width-right, thickness, depth, color, material, part);
        box(left, y, z, right-left, thickness, back-z, color, material, part);
        box(left, y, front, right-left, thickness, z+depth-front, color, material, part);
      }

      const sinkWidth = Math.min(52, (length-depth)*0.58);
      const sinkX = (length-depth-sinkWidth)*0.48;
      const sinkZ = 8;
      const sinkDepth = depth-15;
      const sinkCutout = {left:sinkX, right:sinkX+sinkWidth, back:sinkZ, front:sinkZ+sinkDepth};
      const rim = 1.5;
      const bowl = {left:sinkCutout.left+rim, right:sinkCutout.right-rim,
        back:sinkCutout.back+rim, front:sinkCutout.front-rim};
      const counterTop = lowerHeight+4;
      const bottom = lowerHeight-11;

      // The slab has a true opening. The basin sits inside it instead of on a second slab.
      surround(0, lowerHeight, 0, length, 4, depth+2, sinkCutout,
        model.counterColor, model.counterMaterial, 'Mesón principal');
      box(length-depth-2, lowerHeight, depth+2, depth+2, 4, returnLength-depth-2,
        model.counterColor, model.counterMaterial, 'Mesón de retorno');

      surround(sinkX, bottom, sinkZ, sinkWidth, counterTop+0.5-bottom, sinkDepth, bowl,
        '#a3a9a6', 'steel', 'Lavaplatos');
      box(bowl.left, bottom, bowl.back, bowl.right-bowl.left, 1, bowl.front-bowl.back,
        '#535e60', 'steel', 'Interior del lavaplatos');
      const faucetX = sinkX+sinkWidth/2;
      box(faucetX, counterTop, 4, 2.2, 22, 2.2, '#b4bbba', 'steel', 'Grifo');
      box(faucetX, counterTop+21, 6.2, 2.2, 2.2, 12, '#b4bbba', 'steel', 'Salida del grifo');

      const cookLength = Math.min(56, returnLength-depth-8);
      const cookZ = (returnLength+depth-cookLength)/2;
      const cookWidth = depth-9;
      box(length-depth+4, 92, cookZ, cookWidth, 1.6, cookLength, '#252929', 'glass', 'Cubierta de cocción');
      for (let row = 0; row < 2; row++) {
        for (let column = 0; column < 2; column++) {
          box(length-depth+6 + row*cookWidth/2, 93.6, cookZ+2+column*cookLength/2,
            cookWidth/2-4, 0.7, cookLength/2-4, '#464846', 'glass',
            'Zona de cocción ' + (row*2+column+1));
        }
      }

      function fronts(run, start, baseY, doorHeight, at, returned) {
        const count = Math.max(1, Math.round(run / 52));
        const unit = run / count;
        for (let i = 0; i < count; i++) {
          const position = start + i * unit + 1;
          const panelY = baseY + 3;
          const part = 'Puerta ' + (baseY > lowerHeight ? 'alta' : 'baja') +
            (returned ? ' de retorno ' : ' principal ') + (i+1);
          const handle = 'Tirador · ' + part.toLowerCase();
          const hinge = openDoors.has(part) ? {
            x: returned ? at : position,
            z: returned ? position : at,
            angle: Math.PI*0.44
          } : null;
          if (returned) {
            box(at-2, panelY, position, 2, doorHeight, unit-2, model.cabinetColor, model.cabinetMaterial, part, hinge);
            box(at-4, panelY+doorHeight*0.68, position+7, 2.2, 2.5, 11, finishes.hardware.color, 'hardware', handle, hinge);
          } else {
            box(position, panelY, at, unit-2, doorHeight, 2, model.cabinetColor, model.cabinetMaterial, part, hinge);
            box(position+7, panelY+doorHeight*0.68, at+2, 11, 2.5, 2.2, finishes.hardware.color, 'hardware', handle, hinge);
          }
        }
      }

      fronts(length-depth, 0, 4, 76, depth, false);
      fronts(returnLength-depth, depth, 4, 76, length-depth, true);
      const upperHeight = totalHeight - upperBottom;
      cabinet(0, upperBottom, 0, length, upperHeight, upperDepth, false, 'Gabinete alto principal');
      cabinet(length-upperDepth, upperBottom, upperDepth, upperDepth, upperHeight, returnLength-upperDepth, true, 'Gabinete alto de retorno');
      fronts(length-upperDepth, 0, upperBottom, upperHeight-6, upperDepth, false);
      fronts(returnLength-upperDepth, upperDepth, upperBottom, upperHeight-6, length-upperDepth, true);

    }

    updateReal(realBoxes);
    const options = [...pieces.keys()];
    if (!pieces.has(selected)) selected = '';
    if (inspect && (options.length !== partNames.length || options.some((name, i) => name !== partNames[i]))) {
      inspect.replaceChildren(new Option('Vista completa', ''), ...options.map(name => new Option(name, name)));
      partNames = options;
    }
    if (inspect) inspect.value = selected;
    const target = pieces.get(selected);
    const bounds = points => ({
      left: Math.min(...points.map(p => p[0])), right: Math.max(...points.map(p => p[0])),
      top: Math.min(...points.map(p => p[1])), bottom: Math.max(...points.map(p => p[1]))
    });
    const fit = ({left,right,top,bottom}) => Math.min((width-38)/(right-left), (height-38)/(bottom-top));
    const complete = bounds(vertices);
    const frame = target ? bounds(target.corners) : complete;
    const overviewScale = fit(complete);
    const scale = zoom * (target ? Math.min(Math.max(fit(frame)*0.85, overviewScale*1.45), overviewScale*5) : overviewScale);
    const point = ([x,y,z]) => [
      width/2+panX+(x-(frame.left+frame.right)/2)*scale,
      height/2+panY+(y-(frame.top+frame.bottom)/2)*scale,
      z
    ];

    const background = context.createLinearGradient(0,0,0,height);
    background.addColorStop(0, '#faf7f1');
    background.addColorStop(1, '#e7ded0');
    context.fillStyle = background;
    context.fillRect(0,0,width,height);
    if (!target && pitch < 80) {
      context.save();
      context.translate(width/2,height*0.86);
      context.scale(width*0.32,height*0.095);
      const shadow = context.createRadialGradient(0,0,0,0,0,1);
      shadow.addColorStop(0,'#49371d46');
      shadow.addColorStop(1,'#49371d00');
      context.fillStyle = shadow;
      context.fillRect(-1,-1,2,2);
      context.restore();
    }

    const inspectingWorktop = /lavaplatos|grifo|mesón|cocción/i.test(selected);
    const visibleFaces = inspectingWorktop ? faces.filter(face => !face.overhead) : faces;
    surfaces.draw(context, visibleFaces.map(face => ({...face, points: face.points.map(point)})), width, height, selected);
    if (detail && sample && detailText) {
      detail.hidden = !target;
      selectedModule = moduleNames.get(selected) ?? -1;
      if (moduleEditor) {
        moduleEditor.hidden = selectedModule < 0;
        if (selectedModule >= 0) {
          for (const input of moduleControls) {
            if (document.activeElement !== input) input.value = layoutModules[selectedModule][input.dataset.moduleSize];
          }
        }
      }
      if (target) {
        const finish = finishes[target.material];
        detailText.textContent = selected + ' · ' + finish.name;
        if (pieceMaterial && pieceMaterial.value !== target.material) {
          listMaterials(pieceMaterial, finishes, retired, target.material);
        }
        if (pieceColor) pieceColor.value = target.color;
        if (clearPiece) clearPiece.disabled = !Object.hasOwn(partFinishes, selected);
        if (doorButton) {
          const open = openDoors.has(selected);
          doorButton.hidden = !selected.startsWith('Puerta ');
          doorButton.textContent = open ? 'Cerrar puerta' : 'Abrir puerta';
          doorButton.setAttribute('aria-pressed', String(open));
        }
        const swatch = sample.getContext('2d');
        swatch.fillStyle = target.color;
        swatch.fillRect(0,0,sample.width,sample.height);
        const texture = finishTexture(finish.texture);
        if (texture) swatch.drawImage(texture,0,0,sample.width,sample.height);
      }
    }
  }

  section.addEventListener('input', event => {
    const name = event.target.dataset.model;
    if (!name) return;
    if (name === 'pitch') pitch = Number(event.target.value);
    if (name === 'cabinetMaterial' || name === 'counterMaterial') {
      const colorControl = name === 'cabinetMaterial' ? controls.cabinetColor : controls.counterColor;
      colorControl.value = finishes[event.target.value].color;
      refreshMaterialControls();
    }
    draw();
  });
  refreshMaterialControls();
  new ResizeObserver(draw).observe(canvas);
  return {read, reset, activate, applyLayout};
}
