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

const finishes = {
  wood: {name: 'Madera natural', color: '#b88960', texture: 'wood'},
  oak: {name: 'Roble', color: '#bd9567', texture: 'oak'},
  walnut: {name: 'Nogal', color: '#694733', texture: 'wood'},
  teak: {name: 'Teca', color: '#b77943', texture: 'wood'},
  melamine: {name: 'Melamina', color: '#e3dfd2', texture: 'melamine'},
  lacquer: {name: 'Lacado', color: '#799081', texture: 'sheen'},
  matte: {name: 'Laminado mate', color: '#424b43', texture: 'melamine'},
  quartz: {name: 'Cuarzo', color: '#eee7da', texture: 'quartz'},
  granite: {name: 'Granito', color: '#686867', texture: 'granite'},
  marble: {name: 'Mármol', color: '#f0eee8', texture: 'marble'},
  sintered: {name: 'Piedra sinterizada', color: '#cfc7b9', texture: 'marble'},
  concrete: {name: 'Cemento pulido', color: '#a9a59d', texture: 'concrete'},
  steel: {name: 'Acero inoxidable', color: '#b4bbba', texture: 'sheen'},
  hardware: {name: 'Metal cepillado', color: '#777269', texture: 'sheen'},
  glass: {name: 'Vidrio negro', color: '#282a2a', texture: 'sheen'}
};

const sides = [
  {points: [0, 1, 2, 3], normal: [0, -1, 0]},
  {points: [4, 7, 6, 5], normal: [0, 1, 0]},
  {points: [0, 4, 5, 1], normal: [0, 0, -1]},
  {points: [3, 2, 6, 7], normal: [0, 0, 1]},
  {points: [0, 3, 7, 4], normal: [-1, 0, 0]},
  {points: [1, 5, 6, 2], normal: [1, 0, 0]}
];

export function setupKitchenModel(container) {
  let section = document.getElementById('kitchenModel');
  if (container) {
    const template = document.getElementById('kitchenModelTemplate');
    section = template.content.firstElementChild.cloneNode(true);
    container.append(section);
  }
  const canvas = section.querySelector('canvas');
  const context = canvas.getContext('2d');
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
  let partFinishes = {};
  let pitch = 27;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let drag = null;
  let selected = '';
  let drawnFaces = [];
  let partNames = [];

  function selectPart(name) {
    selected = name;
    zoom = 1;
    panX = panY = 0;
    if (inspect) inspect.value = name;
    draw();
  }

  function contains(points, x, y) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if ((yi > y) !== (yj > y) && x < (xj-xi)*(y-yi)/(yj-yi)+xi) inside = !inside;
    }
    return inside;
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    const hit = drawnFaces.findLast(face => contains(face.points, event.clientX-rect.left, event.clientY-rect.top));
    if (hit?.part) selectPart(hit.part);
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
    pieceMaterial.replaceChildren(...Object.entries(finishes).map(([value, finish]) => new Option(finish.name, value)));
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
    return model;
  }

  function reset(model = null) {
    selected = '';
    partFinishes = Object.fromEntries(Object.entries(model?.partFinishes ?? {}).filter(([, finish]) =>
      finish && Object.hasOwn(finishes, finish.material) && /^#[0-9a-f]{6}$/i.test(finish.color)));
    openDoors.clear();
    pitch = 27;
    zoom = 1;
    panX = panY = 0;
    if (controls.pitch) controls.pitch.value = pitch;
    section.hidden = !model;
    for (const [name, [fallback]] of Object.entries(dimensions)) controls[name].value = model?.[name] ?? fallback;
    controls.cabinetMaterial.value = model?.cabinetMaterial || 'wood';
    controls.counterMaterial.value = model?.counterMaterial || 'quartz';
    controls.cabinetColor.value = model?.cabinetColor || finishes.wood.color;
    controls.counterColor.value = model?.counterColor || finishes.quartz.color;
    controls.angle.value = 325;
    draw();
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
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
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
    const faces = [];
    const vertices = [];
    const pieces = new Map();

    function box(x, y, z, w, h, d, color, material, part, hinge) {
      const customized = Object.hasOwn(partFinishes, part) ? partFinishes[part] : null;
      if (customized) ({color, material} = customized);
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
        const [nx, ny, nz] = facing;
        faces.push({
          points: face, depth: face.reduce((sum, p) => sum + p[2], 0) / 4,
          light: 0.77 + ny * 0.16 - nx * 0.10 + nz * 0.07, color, material, part
        });
      }
    }

    const {length, returnLength, depth, height: totalHeight} = model;

    const upperDepth = depth * 0.55;
    const lowerHeight = 88;
    const upperBottom = Math.max(116, totalHeight - 72);
    box(0, 0, 0, length, 7, depth-5, '#4e3c2e', model.cabinetMaterial, 'Zócalo principal');
    box(length-depth+5, 0, depth-5, depth-5, 7, returnLength-depth+5, '#4e3c2e', model.cabinetMaterial, 'Zócalo de retorno');
    function cabinet(x, y, z, w, h, d, returned, part) {
      const panel = 2;
      const pieces = [
        [x,y,z,w,panel,d], [x,y+h-panel,z,w,panel,d],
        [x,y+h*0.48,z,w,panel,d]
      ];
      if (returned) {
        pieces.push([x+w-panel,y,z,panel,h,d], [x,y,z,w,h,panel], [x,y,z+d-panel,w,h,panel]);
      } else {
        pieces.push([x,y,z,w,h,panel], [x,y,z,panel,h,d], [x+w-panel,y,z,panel,h,d]);
      }
      for (const dimensions of pieces) box(...dimensions, model.cabinetColor, model.cabinetMaterial, part);
    }

    cabinet(0, 7, 0, length, lowerHeight-7, depth, false, 'Gabinete bajo principal');
    cabinet(length-depth, 7, depth, depth, lowerHeight-7, returnLength-depth, true, 'Gabinete bajo de retorno');
    box(0, lowerHeight, 0, length, 4, depth+2, model.counterColor, model.counterMaterial, 'Mesón principal');
    box(length-depth-2, lowerHeight, depth+2, depth+2, 4, returnLength-depth-2, model.counterColor, model.counterMaterial, 'Mesón de retorno');

    const sinkWidth = Math.min(52, (length-depth) * 0.58);
    const sinkX = (length-depth-sinkWidth) * 0.48;
    box(sinkX, 92, 5, sinkWidth, 1, depth-12, '#a3a9a6', 'steel', 'Lavaplatos');
    box(sinkX+3, 93, 8, sinkWidth-6, 0.7, depth-18, '#535e60', 'steel', 'Interior del lavaplatos');
    box(sinkX+sinkWidth/2, 93, 5, 2.2, 22, 2.2, '#b4bbba', 'steel', 'Grifo');
    box(sinkX+sinkWidth/2, 114, 5, 2.2, 2.2, 12, '#b4bbba', 'steel', 'Salida del grifo');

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
    const point = ([x,y]) => [
      width/2+panX+(x-(frame.left+frame.right)/2)*scale,
      height/2+panY+(y-(frame.top+frame.bottom)/2)*scale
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

    faces.sort((a, b) => a.depth - b.depth);
    drawnFaces = [];
    for (const face of faces) {
      const points = face.points.map(point);
      drawnFaces.push({points, part: face.part});
      const [origin, first, , last] = points;
      context.beginPath();
      points.forEach(([x,y], i) => i ? context.lineTo(x,y) : context.moveTo(x,y));
      context.closePath();
      const rgb = [1,3,5].map(i => Math.round(parseInt(face.color.slice(i,i+2),16)*face.light));
      context.fillStyle = 'rgb(' + rgb.join(',') + ')';
      context.fill();
      const texture = finishTexture(finishes[face.material]?.texture);
      if (texture) {
        context.save();
        context.clip();
        context.transform(first[0]-origin[0],first[1]-origin[1],last[0]-origin[0],last[1]-origin[1],origin[0],origin[1]);
        context.drawImage(texture,0,0,1,1);
        context.restore();
      }
      context.strokeStyle = face.part === selected ? '#335c42' : '#2f2b2750';
      context.lineWidth = face.part === selected ? 1.3 : 0.65;
      context.stroke();
    }
    if (detail && sample && detailText) {
      detail.hidden = !target;
      if (target) {
        const finish = finishes[target.material];
        detailText.textContent = selected + ' · ' + finish.name;
        if (pieceMaterial) pieceMaterial.value = target.material;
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
    if (name === 'cabinetMaterial') controls.cabinetColor.value = finishes[event.target.value].color;
    if (name === 'counterMaterial') controls.counterColor.value = finishes[event.target.value].color;
    draw();
  });
  new ResizeObserver(draw).observe(canvas);
  return {read, reset, activate};
}
