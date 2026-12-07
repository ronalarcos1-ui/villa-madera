const size = 256;
const cache = new Map();

export function finishTexture(kind) {
  if (!kind) return null;
  if (cache.has(kind)) return cache.get(kind);
  const texture = document.createElement('canvas');
  texture.width = texture.height = size;
  const ctx = texture.getContext('2d');
  let seed = 1471;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  if (kind === 'wood' || kind === 'oak') {
    for (let i = 0; i < 320; i++) {
      const x = random() * size;
      const wiggle = (random() - 0.5) * (kind === 'oak' ? 24 : 12);
      ctx.strokeStyle = i % 4 ? 'rgba(29,14,6,0.075)' : 'rgba(255,240,213,0.18)';
      ctx.lineWidth = 0.3 + random() * 1.25;
      ctx.beginPath();
      ctx.moveTo(x, -1);
      ctx.bezierCurveTo(x + wiggle, 72, x - wiggle, 184, x + wiggle / 2, size+1);
      ctx.stroke();
    }
  } else if (kind === 'marble') {
    for (let i = 0; i < 38; i++) {
      const y = random() * size;
      const wave = 25 + random() * 65;
      ctx.strokeStyle = i % 5 === 0 ? 'rgba(65,61,55,0.32)' : 'rgba(91,82,71,0.09)';
      ctx.lineWidth = i % 5 === 0 ? 1 + random() * 2 : 0.5 + random() * 5;
      ctx.beginPath();
      ctx.moveTo(-5, y);
      ctx.bezierCurveTo(80, y - wave, 122, y + wave, size+5, y - 70);
      ctx.stroke();
    }
  } else if (kind === 'granite' || kind === 'quartz' || kind === 'concrete' || kind === 'melamine') {
    for (let i = 0; i < 2800; i++) {
      const x = random() * size, y = random() * size;
      const grain = kind === 'granite' ? 1 + random() * 3 : 0.45 + random() * 1.1;
      ctx.fillStyle = i % 3 ? 'rgba(32,26,20,0.17)' : 'rgba(255,255,255,0.45)';
      if (kind === 'melamine') ctx.globalAlpha = 0.35;
      ctx.fillRect(x, y, grain, grain * 0.85);
    }
  } else {
    const sheen = ctx.createLinearGradient(0, 0, size, size);
    sheen.addColorStop(0, '#ffffff2e');
    sheen.addColorStop(0.42, '#ffffff00');
    sheen.addColorStop(1, '#29272522');
    ctx.fillStyle = sheen;
    ctx.fillRect(0,0,size,size);
  }
  cache.set(kind, texture);
  return texture;
}
