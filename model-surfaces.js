import {finishTexture} from './finish-textures.js';

const texturePixels = new Map();

function pixelsFor(kind) {
  if (!kind) return null;
  if (!texturePixels.has(kind)) {
    const texture = finishTexture(kind);
    texturePixels.set(kind, texture.getContext('2d').getImageData(0, 0, texture.width, texture.height));
  }
  return texturePixels.get(kind);
}

export function createSurfaceRenderer() {
  const layer = document.createElement('canvas');
  const context = layer.getContext('2d');
  let image, depths, visibleFaces, parts = [];
  let scale = 1;

  function draw(target, faces, width, height, selected) {
    scale = Math.min(window.devicePixelRatio || 1, 1.5);
    const columns = Math.max(1, Math.round(width * scale));
    const rows = Math.max(1, Math.round(height * scale));
    if (!image || layer.width !== columns || layer.height !== rows) {
      layer.width = columns;
      layer.height = rows;
      image = context.createImageData(columns, rows);
      depths = new Float32Array(columns * rows);
      visibleFaces = new Int32Array(columns * rows);
    }
    image.data.fill(0);
    depths.fill(-Infinity);
    visibleFaces.fill(-1);
    parts = faces.map(face => face.part);

    for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
      const {points, part, color, texture} = faces[faceIndex];
      const [[x0,y0,z0],[x1,y1,z1],,[x3,y3,z3]] = points;
      const ax = (x1-x0)*scale, ay = (y1-y0)*scale;
      const bx = (x3-x0)*scale, by = (y3-y0)*scale;
      const determinant = ax*by-ay*bx;
      if (Math.abs(determinant) < 0.01) continue;

      const projectedX = points.map(point => point[0]*scale);
      const projectedY = points.map(point => point[1]*scale);
      const left = Math.max(0, Math.floor(Math.min(...projectedX)));
      const top = Math.max(0, Math.floor(Math.min(...projectedY)));
      const right = Math.min(columns-1, Math.ceil(Math.max(...projectedX)));
      const bottom = Math.min(rows-1, Math.ceil(Math.max(...projectedY)));
      const inv = 1/determinant;
      const du = by*inv, dv = -ay*inv;
      const zU = z1-z0, zV = z3-z0;
      const red = parseInt(color.slice(1,3),16);
      const green = parseInt(color.slice(3,5),16);
      const blue = parseInt(color.slice(5,7),16);
      const material = pixelsFor(texture);
      const highlighted = part === selected;
      const outline = highlighted ? 1.1*scale : 0.55*scale;
      const edgeU = outline * Math.hypot(bx,by) / Math.abs(determinant);
      const edgeV = outline * Math.hypot(ax,ay) / Math.abs(determinant);

      for (let y = top; y <= bottom; y++) {
        const dy = y+0.5-y0*scale;
        const dx = left+0.5-x0*scale;
        let u = (dx*by-dy*bx)*inv;
        let v = (ax*dy-ay*dx)*inv;
        for (let x = left; x <= right; x++, u += du, v += dv) {
          if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
          const pixel = y*columns+x;
          const depth = z0+u*zU+v*zV;
          if (depth <= depths[pixel]) continue;
          depths[pixel] = depth;
          visibleFaces[pixel] = faceIndex;
          const i = pixel*4;
          const edge = u < edgeU || 1-u < edgeU || v < edgeV || 1-v < edgeV;
          if (edge && highlighted) {
            image.data[i] = 51;
            image.data[i+1] = 92;
            image.data[i+2] = 66;
          } else {
            const shade = edge ? 0.83 : 1;
            if (material) {
              const j = (Math.floor(v*material.height)*material.width + Math.floor(u*material.width))*4;
              const alpha = material.data[j+3]/255;
              image.data[i] = shade*(red*(1-alpha)+material.data[j]*alpha);
              image.data[i+1] = shade*(green*(1-alpha)+material.data[j+1]*alpha);
              image.data[i+2] = shade*(blue*(1-alpha)+material.data[j+2]*alpha);
            } else {
              image.data[i] = red*shade;
              image.data[i+1] = green*shade;
              image.data[i+2] = blue*shade;
            }
          }
          image.data[i+3] = 255;
        }
      }
    }
    context.putImageData(image, 0, 0);
    target.drawImage(layer, 0, 0, width, height);
  }

  function partAt(x, y) {
    const column = Math.floor(x*scale), row = Math.floor(y*scale);
    if (!visibleFaces || column < 0 || row < 0 || column >= layer.width || row >= layer.height) return null;
    return parts[visibleFaces[row*layer.width+column]];
  }

  return {draw, partAt};
}
