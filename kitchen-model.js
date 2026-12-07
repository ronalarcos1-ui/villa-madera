const dimensions = {
  length: [300, 120, 700],
  returnLength: [230, 120, 700],
  depth: [60, 35, 85],
  height: [220, 155, 310]
};

const finishes = {
  wood: {color: '#b88960', grain: true},
  melamine: {color: '#e3dfd2'},
  lacquer: {color: '#799081'},
  quartz: {color: '#eee7da'},
  granite: {color: '#686867', grain: true}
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
    return model;
  }

  function reset(model = null) {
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
    const yaw = Number(controls.angle.value) * Math.PI / 180;
    const elevation = 0.48;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const tilt = Math.sin(elevation), lift = Math.cos(elevation);
    const project = ([x, y, z]) => [
      x * cos - z * sin,
      -y * lift + (x * sin + z * cos) * tilt,
      y * tilt + (x * sin + z * cos) * lift
    ];
    const faces = [];
    const vertices = [];

    function box(x, y, z, w, h, d, color, grain = false) {
      const corners = [
        [x,y,z], [x+w,y,z], [x+w,y,z+d], [x,y,z+d],
        [x,y+h,z], [x+w,y+h,z], [x+w,y+h,z+d], [x,y+h,z+d]
      ].map(project);
      vertices.push(...corners);
      for (const {points, normal} of sides) {
        if (project(normal)[2] <= 0) continue;
        const face = points.map(i => corners[i]);
        const [nx, ny, nz] = normal;
        faces.push({
          points: face, depth: face.reduce((sum, p) => sum + p[2], 0) / 4,
          light: 0.78 + ny * 0.14 + nx * 0.08 + nz * 0.05, color, grain: grain && ny === 0
        });
      }
    }

    const {length, returnLength, depth, height: totalHeight} = model;
    const cabinetGrain = !!finishes[model.cabinetMaterial].grain;
    const counterGrain = !!finishes[model.counterMaterial].grain;
    const upperDepth = depth * 0.55;
    const lowerHeight = 88;
    const upperBottom = Math.max(116, totalHeight - 72);
    box(0, 0, 0, length, lowerHeight, depth, model.cabinetColor, cabinetGrain);
    box(length-depth, 0, depth, depth, lowerHeight, returnLength-depth, model.cabinetColor, cabinetGrain);
    box(0, lowerHeight, 0, length, 4, depth+2, model.counterColor, counterGrain);
    box(length-depth-2, lowerHeight, depth+2, depth+2, 4, returnLength-depth-2, model.counterColor, counterGrain);

    function fronts(run, start, baseY, doorHeight, at, returned) {
      const count = Math.max(1, Math.round(run / 52));
      const unit = run / count;
      for (let i = 0; i < count; i++) {
        const position = start + i * unit + 1;
        const panelY = baseY + 3;
        if (returned) {
          box(at-2, panelY, position, 2, doorHeight, unit-2, model.cabinetColor, cabinetGrain);
          box(at-4, panelY+doorHeight*0.68, position+7, 2.2, 2.5, 11, '#4d493e');
        } else {
          box(position, panelY, at, unit-2, doorHeight, 2, model.cabinetColor, cabinetGrain);
          box(position+7, panelY+doorHeight*0.68, at+2, 11, 2.5, 2.2, '#4d493e');
        }
      }
    }

    fronts(length-depth, 0, 4, 76, depth, false);
    fronts(returnLength-depth, depth, 4, 76, length-depth, true);
    const upperHeight = totalHeight - upperBottom;
    box(0, upperBottom, 0, length, upperHeight, upperDepth, model.cabinetColor, cabinetGrain);
    box(length-upperDepth, upperBottom, upperDepth, upperDepth, upperHeight, returnLength-upperDepth, model.cabinetColor, cabinetGrain);
    fronts(length-upperDepth, 0, upperBottom, upperHeight-6, upperDepth, false);
    fronts(returnLength-upperDepth, upperDepth, upperBottom, upperHeight-6, length-upperDepth, true);

    const xs = vertices.map(p => p[0]), ys = vertices.map(p => p[1]);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    const scale = Math.min((width-32)/(right-left), (height-36)/(bottom-top));
    const point = ([x,y]) => [width/2+(x-(left+right)/2)*scale, height/2+(y-(top+bottom)/2)*scale];
    faces.sort((a, b) => a.depth - b.depth);
    for (const face of faces) {
      const vertices = face.points.map(point);
      context.beginPath();
      vertices.forEach(([x,y], i) => i ? context.lineTo(x,y) : context.moveTo(x,y));
      context.closePath();
      const rgb = [1,3,5].map(i => Math.round(parseInt(face.color.slice(i,i+2),16)*face.light));
      context.fillStyle = 'rgb(' + rgb.join(',') + ')';
      context.fill();
      context.strokeStyle = '#2f2b2733';
      context.lineWidth = 0.65;
      context.stroke();
      if (!face.grain) continue;
      context.save();
      context.clip();
      const minX = Math.min(...vertices.map(p => p[0])), maxX = Math.max(...vertices.map(p => p[0]));
      context.strokeStyle = '#38241912';
      context.beginPath();
      for (let x = minX + 4; x < maxX; x += 6) {
        context.moveTo(x, 0);
        context.lineTo(x+7, height);
      }
      context.stroke();
      context.restore();
    }
  }

  section.addEventListener('input', event => {
    const name = event.target.dataset.model;
    if (name === 'cabinetMaterial') controls.cabinetColor.value = finishes[event.target.value].color;
    if (name === 'counterMaterial') controls.counterColor.value = finishes[event.target.value].color;
    draw();
  });
  new ResizeObserver(draw).observe(canvas);
  return {read, reset, activate};
}
