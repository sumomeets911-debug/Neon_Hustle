import { WORLD_WIDTH, WORLD_HEIGHT, PALETTE, DISTRICTS } from './config.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ROAD_X = [460, 1020, 1540, 2060, 2580, 3120, 3660, 4240, 4760];
export const ROAD_Y = [380, 920, 1480, 1980, 2480, 2820];
export const ROAD_WIDTH = 94;

export class World {
  constructor() {
    this.width = WORLD_WIDTH;
    this.height = WORLD_HEIGHT;
    this.rng = mulberry32(20261211);

    this.buildings = [];
    this.trees = [];
    this.props = []; // containers, rocks, pools, cacti, boats/piers
    this.piers = [];
    this.streetlamps = [];
    this.puddles = [];
    this.chunks = [];
    this.chunkW = 1300;
    this.chunkH = 950;

    this._buildCity();
    this._bakeTerrainChunks();
  }

  isWater(x, y) {
    // Piers are walkable/driveable decking above water
    for (const p of this.piers) {
      if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) {
        return false;
      }
    }
    // Neon Bay coastline (wavy shore around y = 3040)
    if (x < 3300) {
      const wave = Math.sin(x * 0.0028) * 38 + Math.cos(x * 0.007) * 16;
      return y > 3040 + wave;
    }
    // Iron Harbour shipping basin & east canal
    if (y > 3060) return true;
    if (x > 4600 && y > 2400) return true;
    return false;
  }

  isBeach(x, y) {
    if (x >= 3250) return false;
    const wave = Math.sin(x * 0.0028) * 38 + Math.cos(x * 0.007) * 16;
    const shoreY = 3040 + wave;
    return y >= shoreY - 190 && y <= shoreY + 12;
  }

  isRoad(x, y) {
    const half = ROAD_WIDTH * 0.5;
    // Roads don't cross deep water
    if (y > 2875) return false;
    for (const rx of ROAD_X) {
      if (Math.abs(x - rx) <= half) {
        // Dust Valley eastern highway stops cleanly or becomes desert road
        return true;
      }
    }
    for (const ry of ROAD_Y) {
      if (Math.abs(y - ry) <= half) {
        if (ry === 2820 && x > 4560) return false;
        return true;
      }
    }
    return false;
  }

  _buildCity() {
    // 1. Piers along Neon Bay & Iron Harbour
    this.piers = [
      { x: 640, y: 2940, w: 68, h: 310, color: '#4c3834', trim: PALETTE.pink },
      { x: 1460, y: 2950, w: 72, h: 330, color: '#4c3834', trim: PALETTE.cyan },
      { x: 2340, y: 2940, w: 72, h: 300, color: '#4c3834', trim: PALETTE.orange },
      { x: 3560, y: 2960, w: 96, h: 280, color: '#3b4254', trim: '#38f8a8' },
    ];

    // 2. Signature Landmarks (explicitly placed for clarity & missions)
    const landmarks = [
      // Neon Bay Nightclubs & Luxury Hotels
      { x: 560, y: 2560, w: 220, h: 150, height: 48, roof: '#1d1236', wall: '#130c26', neon: PALETTE.pink, label: 'CLUB MIRAGE', district: 'neon_bay' },
      { x: 1120, y: 2550, w: 250, h: 165, height: 74, roof: '#1b1d3d', wall: '#11142c', neon: PALETTE.cyan, label: 'PALMS LUXURY HOTEL', district: 'neon_bay' },
      { x: 1700, y: 2560, w: 210, h: 150, height: 50, roof: '#211338', wall: '#140c24', neon: PALETTE.purple, label: 'PULSE NIGHTCLUB', district: 'neon_bay' },
      { x: 610, y: 2080, w: 230, h: 180, height: 64, roof: '#1f2342', wall: '#151830', neon: PALETTE.orange, label: 'BAYSIDE RESORT', district: 'neon_bay' },

      // Crown Heights Mansions
      { x: 560, y: 480, w: 240, h: 185, height: 34, roof: '#29224a', wall: '#1b1636', neon: PALETTE.purple, label: 'VILLA SOLARA', district: 'crown_heights', pool: true },
      { x: 1120, y: 470, w: 250, h: 190, height: 36, roof: '#24294a', wall: '#171b36', neon: PALETTE.cyan, label: 'CROWN ESTATE', district: 'crown_heights', pool: true },
      { x: 580, y: 1020, w: 235, h: 175, height: 34, roof: '#2c2348', wall: '#1c1732', neon: PALETTE.pink, label: 'ORCHID MANOR', district: 'crown_heights', pool: true },

      // Downtown Solara Skyscrapers, Banks & Shopping Centres
      { x: 2150, y: 1580, w: 260, h: 210, height: 118, roof: '#1b2645', wall: '#101830', neon: PALETTE.cyan, label: 'SOLARA CENTRAL BANK', district: 'downtown_solara' },
      { x: 2680, y: 1580, w: 280, h: 220, height: 92, roof: '#281d46', wall: '#16112b', neon: PALETTE.pink, label: 'NEON GALLERIA MALL', district: 'downtown_solara' },
      { x: 2150, y: 2080, w: 240, h: 200, height: 145, roof: '#17223e', wall: '#0d152a', neon: PALETTE.purple, label: 'NEXUS TOWER', district: 'downtown_solara' },
      { x: 2700, y: 2080, w: 250, h: 200, height: 132, roof: '#1d2440', wall: '#11162b', neon: PALETTE.orange, label: 'APEX EXCHANGE', district: 'downtown_solara' },

      // Iron Harbour Factories, Warehouses & Shipping Yards
      { x: 3760, y: 1590, w: 320, h: 210, height: 48, roof: '#262d3d', wall: '#181e29', neon: '#38f8a8', label: 'IRONWORKS FOUNDRY', district: 'iron_harbour', factory: true },
      { x: 4330, y: 1590, w: 290, h: 210, height: 42, roof: '#2a3040', wall: '#1a202c', neon: PALETTE.orange, label: 'DOCKSIDE WAREHOUSE 4', district: 'iron_harbour' },
      { x: 3760, y: 2090, w: 310, h: 210, height: 44, roof: '#252c3a', wall: '#171c26', neon: PALETTE.cyan, label: 'HARBOUR LOGISTICS', district: 'iron_harbour' },

      // Dust Valley Abandoned Town & Desert Outpost
      { x: 3760, y: 490, w: 185, h: 130, height: 26, roof: '#4e3529', wall: '#34221a', neon: PALETTE.orange, label: 'RUSTED SALOON', district: 'dust_valley' },
      { x: 4340, y: 490, w: 210, h: 140, height: 24, roof: '#4a362c', wall: '#32241d', neon: '#f59e0b', label: 'STARLIGHT MOTEL', district: 'dust_valley' },
      { x: 3780, y: 1030, w: 190, h: 130, height: 25, roof: '#473329', wall: '#2e211b', neon: PALETTE.pink, label: 'DUST GARAGE', district: 'dust_valley' },
    ];

    for (const lm of landmarks) {
      this.buildings.push(lm);
      if (lm.pool) {
        this.props.push({
          kind: 'pool',
          x: lm.x + lm.w + 26,
          y: lm.y + 30,
          w: 84,
          h: 118,
        });
      }
    }

    // 3. Procedural city blocks filling between road grid
    const blockColors = [PALETTE.cyan, PALETTE.pink, PALETTE.purple, PALETTE.orange];
    for (let xi = 0; xi < ROAD_X.length - 1; xi++) {
      for (let yi = 0; yi < ROAD_Y.length - 1; yi++) {
        const bx = ROAD_X[xi] + ROAD_WIDTH * 0.5 + 32;
        const by = ROAD_Y[yi] + ROAD_WIDTH * 0.5 + 32;
        const bw = ROAD_X[xi + 1] - ROAD_X[xi] - ROAD_WIDTH - 64;
        const bh = ROAD_Y[yi + 1] - ROAD_Y[yi] - ROAD_WIDTH - 64;
        if (bw < 120 || bh < 120) continue;

        const cx = bx + bw * 0.5;
        const cy = by + bh * 0.5;

        // Skip blocks that overlap landmark footprints or water
        if (this.isWater(cx, cy) || this.isBeach(cx, cy)) continue;
        if (this._overlapsBuilding(bx, by, bw, bh, 24)) continue;

        // Dust Valley: sparse desert & mesas instead of dense urban blocks
        if (cx > 2150 && cy < 1450) {
          if (this.rng() < 0.55) {
            this.props.push({
              kind: 'mesa',
              x: cx + (this.rng() - 0.5) * 90,
              y: cy + (this.rng() - 0.5) * 70,
              r: 36 + this.rng() * 42,
            });
          }
          for (let k = 0; k < 3; k++) {
            this.props.push({
              kind: 'cactus',
              x: bx + 30 + this.rng() * (bw - 60),
              y: by + 30 + this.rng() * (bh - 60),
              r: 10 + this.rng() * 6,
            });
          }
          continue;
        }

        // Iron Harbour SE shipping yard containers (near water)
        if (cx > 3700 && cy > 2500) {
          const cols = 3;
          const rows = 2;
          const containerColors = ['#ff7a18', '#00f0ff', '#8b5cf6', '#ff2e93', '#38f8a8'];
          for (let c = 0; c < cols; c++) {
            for (let r = 0; r < rows; r++) {
              if (this.rng() < 0.2) continue;
              this.buildings.push({
                x: bx + 20 + c * 135,
                y: by + 20 + r * 95,
                w: 110,
                h: 44,
                height: 22,
                roof: containerColors[Math.floor(this.rng() * containerColors.length)],
                wall: '#161b28',
                neon: null,
                isContainer: true,
              });
            }
          }
          continue;
        }

        // Crown Heights: mansions + extra garden trees
        if (cx < 2000 && cy < 1450) {
          const w = 165 + this.rng() * 65;
          const h = 125 + this.rng() * 55;
          this.buildings.push({
            x: bx + 30,
            y: by + 30,
            w,
            h,
            height: 28 + this.rng() * 14,
            roof: '#252246',
            wall: '#171530',
            neon: blockColors[Math.floor(this.rng() * 3)],
          });
          for (let t = 0; t < 4; t++) {
            this.trees.push({
              x: bx + 20 + this.rng() * (bw - 40),
              y: by + 20 + this.rng() * (bh - 40),
              r: 18 + this.rng() * 9,
              kind: 'cypress',
            });
          }
          continue;
        }

        // Downtown & Neon Bay: split block into 2-4 stylized buildings
        const subCols = bw > 360 ? 2 : 1;
        const subRows = bh > 280 ? 2 : 1;
        const cellW = bw / subCols;
        const cellH = bh / subRows;
        const isDowntown = cx >= 1450 && cx <= 3650 && cy >= 1450 && cy <= 2550;

        for (let sc = 0; sc < subCols; sc++) {
          for (let sr = 0; sr < subRows; sr++) {
            const pad = 16;
            const px = bx + sc * cellW + pad;
            const py = by + sr * cellH + pad;
            const pw = cellW - pad * 2;
            const ph = cellH - pad * 2;
            const height = isDowntown ? 75 + this.rng() * 72 : 34 + this.rng() * 36;
            const neon = blockColors[Math.floor(this.rng() * blockColors.length)];
            this.buildings.push({
              x: px,
              y: py,
              w: pw,
              h: ph,
              height,
              roof: isDowntown ? '#17203a' : '#201a3c',
              wall: isDowntown ? '#0e1427' : '#131028',
              neon,
            });
          }
        }
      }
    }

    // 4. Tree-lined avenues in Crown Heights & Palms along Neon Bay beach
    for (const rx of [460, 1020, 1540]) {
      for (let y = 140; y < 1420; y += 150) {
        if (this.isRoad(rx - 68, y) || this._overlapsBuilding(rx - 80, y - 12, 24, 24, 6)) continue;
        this.trees.push({ x: rx - 66, y, r: 17, kind: 'cypress' });
        this.trees.push({ x: rx + 66, y, r: 17, kind: 'cypress' });
      }
    }
    for (let x = 140; x < 3050; x += 170) {
      const wave = Math.sin(x * 0.0028) * 38;
      this.trees.push({ x, y: 2878 + wave * 0.5, r: 22, kind: 'palm' });
    }

    // 5. Streetlamps along major roads & boardwalk
    for (const ry of ROAD_Y) {
      for (let x = 160; x < WORLD_WIDTH - 140; x += 260) {
        if (ry === 2820 && x > 4500) continue;
        const color = x < 2200 ? PALETTE.cyan : x < 3650 ? PALETTE.pink : PALETTE.orange;
        this.streetlamps.push({ x, y: ry - ROAD_WIDTH * 0.5 - 8, color });
      }
    }

    // 6. Wet asphalt puddles on roads for neon reflection
    for (const ry of ROAD_Y) {
      for (let x = 220; x < WORLD_WIDTH - 220; x += 240) {
        if (this.rng() < 0.65 && !this.isWater(x, ry)) {
          this.puddles.push({
            x: x + (this.rng() - 0.5) * 140,
            y: ry + (this.rng() - 0.5) * 44,
            rx: 26 + this.rng() * 34,
            ry: 12 + this.rng() * 14,
            color: blockColors[Math.floor(this.rng() * blockColors.length)],
          });
        }
      }
    }
  }

  _overlapsBuilding(x, y, w, h, margin = 0) {
    for (const b of this.buildings) {
      if (
        x - margin < b.x + b.w &&
        x + w + margin > b.x &&
        y - margin < b.y + b.h &&
        y + h + margin > b.y
      ) {
        return true;
      }
    }
    return false;
  }

  // Checks circle vs building rectangles for collision
  resolveCircleCollision(ent, radius) {
    // World boundary clamp
    ent.x = Math.max(radius + 12, Math.min(this.width - radius - 12, ent.x));
    ent.y = Math.max(radius + 12, Math.min(this.height - radius - 12, ent.y));

    for (const b of this.buildings) {
      const closestX = Math.max(b.x, Math.min(ent.x, b.x + b.w));
      const closestY = Math.max(b.y, Math.min(ent.y, b.y + b.h));
      const dx = ent.x - closestX;
      const dy = ent.y - closestY;
      const distSq = dx * dx + dy * dy;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = radius - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        ent.x += nx * overlap;
        ent.y += ny * overlap;
        if (typeof ent.vx === 'number' && typeof ent.vy === 'number') {
          const vn = ent.vx * nx + ent.vy * ny;
          if (vn < 0) {
            ent.vx -= 1.35 * vn * nx;
            ent.vy -= 1.35 * vn * ny;
            return Math.abs(vn);
          }
        }
      }
    }
    return 0;
  }

  _bakeTerrainChunks() {
    const cols = Math.ceil(this.width / this.chunkW);
    const rows = Math.ceil(this.height / this.chunkH);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ox = c * this.chunkW;
        const oy = r * this.chunkH;
        const canvas = document.createElement('canvas');
        canvas.width = this.chunkW;
        canvas.height = this.chunkH;
        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.translate(-ox, -oy);
        this._drawStaticTerrain(ctx, ox, oy, this.chunkW, this.chunkH);
        ctx.restore();
        this.chunks.push({ x: ox, y: oy, canvas });
      }
    }
  }

  _drawStaticTerrain(ctx, vx, vy, vw, vh) {
    // Base city ground
    ctx.fillStyle = '#0e1120';
    ctx.fillRect(vx, vy, vw, vh);

    // District ground biomes
    // Crown Heights (lush dark emerald lawns)
    ctx.fillStyle = '#12292a';
    ctx.fillRect(0, 0, 2050, 1500);

    // Dust Valley (warm desert ochre)
    ctx.fillStyle = '#4e2f23';
    ctx.fillRect(2050, 0, 3150, 1500);
    ctx.fillStyle = '#603929';
    ctx.fillRect(2200, 180, 2700, 1140);

    // Downtown Solara (sleek urban concrete)
    ctx.fillStyle = '#131628';
    ctx.fillRect(1450, 1500, 2200, 1050);

    // Iron Harbour (industrial dark slate)
    ctx.fillStyle = '#161a26';
    ctx.fillRect(3100, 1500, 2100, 2300);

    // Neon Bay (vibrant coastal boardwalk plaza + sandy beach)
    ctx.fillStyle = '#17142c';
    ctx.fillRect(0, 1500, 3100, 1400);

    // Beach sand strip along Neon Bay
    ctx.fillStyle = '#9c7856';
    ctx.beginPath();
    ctx.moveTo(0, 2860);
    for (let x = 0; x <= 3300; x += 60) {
      const wave = Math.sin(x * 0.0028) * 38 + Math.cos(x * 0.007) * 16;
      ctx.lineTo(x, 3040 + wave);
    }
    ctx.lineTo(3300, 2860);
    ctx.closePath();
    ctx.fill();

    // Ocean water (Neon Bay & Iron Harbour basin)
    const waterGrad = ctx.createLinearGradient(0, 2980, 0, 3800);
    waterGrad.addColorStop(0, '#0d3f66');
    waterGrad.addColorStop(0.28, '#082545');
    waterGrad.addColorStop(1, '#041226');
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.moveTo(0, 3800);
    for (let x = 0; x <= 3300; x += 60) {
      const wave = Math.sin(x * 0.0028) * 38 + Math.cos(x * 0.007) * 16;
      ctx.lineTo(x, 3040 + wave);
    }
    ctx.lineTo(3300, 3060);
    ctx.lineTo(4600, 3060);
    ctx.lineTo(4600, 2400);
    ctx.lineTo(5200, 2400);
    ctx.lineTo(5200, 3800);
    ctx.closePath();
    ctx.fill();

    // Harbour seawall rim
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(3300, 3060);
    ctx.lineTo(4600, 3060);
    ctx.lineTo(4600, 2400);
    ctx.lineTo(5200, 2400);
    ctx.stroke();

    // Roads (sidewalks + wet asphalt + lane markings)
    // Sidewalks
    ctx.fillStyle = '#242944';
    for (const rx of ROAD_X) {
      ctx.fillRect(rx - ROAD_WIDTH * 0.5 - 12, 0, ROAD_WIDTH + 24, 2875);
    }
    for (const ry of ROAD_Y) {
      const endX = ry === 2820 ? 4560 : WORLD_WIDTH;
      ctx.fillRect(0, ry - ROAD_WIDTH * 0.5 - 12, endX, ROAD_WIDTH + 24);
    }

    // Asphalt
    ctx.fillStyle = '#141728';
    for (const rx of ROAD_X) {
      ctx.fillRect(rx - ROAD_WIDTH * 0.5, 0, ROAD_WIDTH, 2875);
    }
    for (const ry of ROAD_Y) {
      const endX = ry === 2820 ? 4560 : WORLD_WIDTH;
      ctx.fillRect(0, ry - ROAD_WIDTH * 0.5, endX, ROAD_WIDTH);
    }

    // Dust Valley dirt tint over roads in NE
    ctx.fillStyle = 'rgba(130, 74, 44, 0.38)';
    ctx.fillRect(2120, 0, 3080, 1440);

    // Center dashed lines
    ctx.strokeStyle = 'rgba(255, 190, 90, 0.52)';
    ctx.lineWidth = 3;
    ctx.setLineDash([24, 24]);
    for (const rx of ROAD_X) {
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx, 2870);
      ctx.stroke();
    }
    for (const ry of ROAD_Y) {
      const endX = ry === 2820 ? 4550 : WORLD_WIDTH;
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(endX, ry);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Swimming pools & desert mesas/cacti
    for (const p of this.props) {
      if (p.kind === 'pool') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(p.x - 6, p.y - 6, p.w + 12, p.h + 12);
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x + 6, p.y + 6, p.w - 12, p.h - 12);
      } else if (p.kind === 'mesa') {
        ctx.fillStyle = '#6f3e29';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8b4e34';
        ctx.beginPath();
        ctx.arc(p.x - 4, p.y - 5, p.r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'cactus') {
        ctx.fillStyle = '#2c6e49';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Piers
    for (const pier of this.piers) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(pier.x + 8, pier.y + 10, pier.w, pier.h);
      ctx.fillStyle = pier.color;
      ctx.fillRect(pier.x, pier.y, pier.w, pier.h);
      ctx.strokeStyle = pier.trim;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(pier.x + 1, pier.y + 1, pier.w - 2, pier.h - 2);
      // Plank lines
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      for (let py = pier.y + 16; py < pier.y + pier.h; py += 16) {
        ctx.beginPath();
        ctx.moveTo(pier.x, py);
        ctx.lineTo(pier.x + pier.w, py);
        ctx.stroke();
      }
    }

    // District watermark labels baked subtly onto road/plaza ground
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '900 32px Inter, sans-serif';
    for (const d of DISTRICTS) {
      ctx.fillStyle = 'rgba(255,255,255,0.11)';
      ctx.fillText(d.name, d.labelPos.x, d.labelPos.y);
    }
    ctx.restore();
  }
}
