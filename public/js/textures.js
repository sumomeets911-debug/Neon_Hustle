import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d') };
}

function toTexture(canvas, { repeatX = 1, repeatY = 1, srgb = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function addNoise(ctx, w, h, amount = 18) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

export function createPBRTextureSet() {
  const textures = {};

  // 1. Cracked Dark Asphalt (color + roughness + bump)
  {
    const { c: colC, ctx: col } = makeCanvas(256, 256);
    const { c: rghC, ctx: rgh } = makeCanvas(256, 256);
    const { c: bmpC, ctx: bmp } = makeCanvas(256, 256);

    col.fillStyle = '#2d3442';
    col.fillRect(0, 0, 256, 256);
    addNoise(col, 256, 256, 20);

    rgh.fillStyle = '#d4d4d4';
    rgh.fillRect(0, 0, 256, 256);
    addNoise(rgh, 256, 256, 25);

    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, 256, 256);
    addNoise(bmp, 256, 256, 36);

    // Glossy puddle patches (low roughness = dark in roughnessMap)
    for (let i = 0; i < 6; i++) {
      const px = Math.random() * 256;
      const py = Math.random() * 256;
      const rx = 18 + Math.random() * 32;
      const ry = 12 + Math.random() * 22;
      rgh.fillStyle = 'rgba(28, 28, 28, 0.72)';
      rgh.beginPath();
      rgh.ellipse(px, py, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
      rgh.fill();

      col.fillStyle = 'rgba(10, 12, 18, 0.35)';
      col.beginPath();
      col.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      col.fill();
    }

    // Cracks
    col.strokeStyle = 'rgba(7, 8, 12, 0.75)';
    bmp.strokeStyle = '#202020';
    for (let k = 0; k < 7; k++) {
      let x = Math.random() * 256;
      let y = Math.random() * 256;
      col.lineWidth = 1.2;
      bmp.lineWidth = 1.6;
      col.beginPath();
      bmp.beginPath();
      col.moveTo(x, y);
      bmp.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (Math.random() - 0.5) * 44;
        y += (Math.random() - 0.5) * 44;
        col.lineTo(x, y);
        bmp.lineTo(x, y);
      }
      col.stroke();
      bmp.stroke();
    }

    textures.asphalt = {
      map: toTexture(colC, { srgb: true }),
      roughnessMap: toTexture(rghC),
      bumpMap: toTexture(bmpC),
    };
  }

  // 2. Weathered Urban Concrete / Sidewalks
  {
    const { c: colC, ctx: col } = makeCanvas(256, 256);
    const { c: bmpC, ctx: bmp } = makeCanvas(256, 256);
    col.fillStyle = '#6b7588';
    col.fillRect(0, 0, 256, 256);
    addNoise(col, 256, 256, 16);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, 256, 256);
    addNoise(bmp, 256, 256, 28);

    col.strokeStyle = 'rgba(18, 20, 25, 0.55)';
    bmp.strokeStyle = '#353535';
    col.lineWidth = 2;
    bmp.lineWidth = 2;
    for (let g = 0; g <= 256; g += 64) {
      col.beginPath(); col.moveTo(g, 0); col.lineTo(g, 256); col.stroke();
      col.beginPath(); col.moveTo(0, g); col.lineTo(256, g); col.stroke();
      bmp.beginPath(); bmp.moveTo(g, 0); bmp.lineTo(g, 256); bmp.stroke();
      bmp.beginPath(); bmp.moveTo(0, g); bmp.lineTo(256, g); bmp.stroke();
    }

    textures.concrete = {
      map: toTexture(colC, { srgb: true }),
      bumpMap: toTexture(bmpC),
    };
  }

  // 3. Glass-Curtain Skyscraper Facade (Downtown Solara)
  {
    const { c: colC, ctx: col } = makeCanvas(256, 256);
    const { c: emC, ctx: em } = makeCanvas(256, 256);
    const { c: rghC, ctx: rgh } = makeCanvas(256, 256);

    col.fillStyle = '#253246';
    col.fillRect(0, 0, 256, 256);
    em.fillStyle = '#000000';
    em.fillRect(0, 0, 256, 256);
    rgh.fillStyle = '#888888';
    rgh.fillRect(0, 0, 256, 256);

    const cols = 8;
    const rows = 8;
    const cw = 256 / cols;
    const ch = 256 / rows;
    for (let x = 0; x < cols; x++) {
      for (let y = 0; y < rows; y++) {
        const px = x * cw + 3;
        const py = y * ch + 4;
        const pw = cw - 6;
        const ph = ch - 8;
        col.fillStyle = '#3d5c80';
        col.fillRect(px, py, pw, ph);
        rgh.fillStyle = '#242424'; // reflective glass panes
        rgh.fillRect(px, py, pw, ph);
        if (Math.random() < 0.45) {
          const warm = Math.random() < 0.5;
          em.fillStyle = warm ? 'rgba(255, 214, 150, 0.85)' : 'rgba(90, 225, 255, 0.82)';
          em.fillRect(px + 2, py + 2, pw - 4, ph - 4);
        }
      }
    }

    textures.skyscraper = {
      map: toTexture(colC, { srgb: true }),
      emissiveMap: toTexture(emC, { srgb: true }),
      roughnessMap: toTexture(rghC),
    };
  }

  // 4. Rusted Corrugated Steel (Iron Harbour Factories & Containers)
  {
    const { c: colC, ctx: col } = makeCanvas(256, 256);
    const { c: bmpC, ctx: bmp } = makeCanvas(256, 256);
    col.fillStyle = '#5c6675';
    col.fillRect(0, 0, 256, 256);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, 256, 256);

    for (let x = 0; x < 256; x += 12) {
      col.fillStyle = x % 24 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.22)';
      col.fillRect(x, 0, 6, 256);
      bmp.fillStyle = x % 24 === 0 ? '#c8c8c8' : '#404040';
      bmp.fillRect(x, 0, 6, 256);
    }
    // Rust patches
    for (let r = 0; r < 22; r++) {
      col.fillStyle = `rgba(${110 + Math.random() * 40}, ${52 + Math.random() * 20}, 28, ${0.18 + Math.random() * 0.28})`;
      col.fillRect(Math.random() * 220, Math.random() * 220, 18 + Math.random() * 34, 24 + Math.random() * 48);
    }
    addNoise(col, 256, 256, 18);

    textures.industrial = {
      map: toTexture(colC, { srgb: true }),
      bumpMap: toTexture(bmpC),
    };
  }

  // 5. Crown Heights Villa Stone & Warm Windows
  {
    const { c: colC, ctx: col } = makeCanvas(256, 256);
    const { c: emC, ctx: em } = makeCanvas(256, 256);
    col.fillStyle = '#b8afa0';
    col.fillRect(0, 0, 256, 256);
    addNoise(col, 256, 256, 16);
    em.fillStyle = '#000000';
    em.fillRect(0, 0, 256, 256);

    for (let x = 18; x < 240; x += 56) {
      for (let y = 26; y < 230; y += 72) {
        col.fillStyle = '#1c2633';
        col.fillRect(x, y, 36, 44);
        if (Math.random() < 0.45) {
          em.fillStyle = 'rgba(255, 206, 130, 0.55)';
          em.fillRect(x + 2, y + 2, 32, 40);
        }
      }
    }
    textures.villa = {
      map: toTexture(colC, { srgb: true }),
      emissiveMap: toTexture(emC, { srgb: true }),
    };
  }

  // 6. Dusty Cracked Desert (Dust Valley)
  {
    const { c: colC, ctx: col } = makeCanvas(256, 256);
    const { c: bmpC, ctx: bmp } = makeCanvas(256, 256);
    col.fillStyle = '#b3744c';
    col.fillRect(0, 0, 256, 256);
    addNoise(col, 256, 256, 30);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, 256, 256);
    addNoise(bmp, 256, 256, 42);

    col.strokeStyle = 'rgba(42, 28, 18, 0.55)';
    bmp.strokeStyle = '#303030';
    for (let i = 0; i < 16; i++) {
      let x = Math.random() * 256;
      let y = Math.random() * 256;
      col.beginPath(); bmp.beginPath();
      col.moveTo(x, y); bmp.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (Math.random() - 0.5) * 52;
        y += (Math.random() - 0.5) * 52;
        col.lineTo(x, y); bmp.lineTo(x, y);
      }
      col.stroke(); bmp.stroke();
    }

    textures.desert = {
      map: toTexture(colC, { srgb: true }),
      bumpMap: toTexture(bmpC),
    };
  }

  // 7. Dark Reflective Coastal Water Bump
  {
    const { c: bmpC, ctx: bmp } = makeCanvas(256, 256);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      bmp.strokeStyle = `rgba(210, 210, 210, 0.25)`;
      bmp.lineWidth = 2.5;
      bmp.beginPath();
      for (let x = 0; x <= 256; x += 16) {
        const wy = y + Math.sin(x * 0.08 + y * 0.1) * 3;
        if (x === 0) bmp.moveTo(x, wy);
        else bmp.lineTo(x, wy);
      }
      bmp.stroke();
    }
    textures.waterBump = toTexture(bmpC, { repeatX: 28, repeatY: 12 });
  }

  return textures;
}

export function createSignTexture(text, accentColor = '#00f0ff') {
  const { c, ctx } = makeCanvas(512, 128);
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#2b3442';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.font = '800 38px "Barlow Condensed", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 18;
  ctx.fillStyle = accentColor;
  ctx.fillText(text, 256, 66);

  // Subtle metallic scan/panel framing
  ctx.shadowBlur = 0;
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, 484, 100);

  return toTexture(c, { srgb: true });
}
