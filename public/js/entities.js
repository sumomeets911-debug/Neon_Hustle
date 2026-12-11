import { CHARACTERS, VEHICLE_SPECS, PALETTE } from './config.js';
import { ROAD_X, ROAD_Y } from './world.js';

let nextId = 1;

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.z = 0; // jump height
    this.vz = 0;
    this.radius = 14;
    this.aimAngle = -Math.PI * 0.5;
    this.activeCharId = 'ryan';
    this.health = 100;
    this.armour = 60;
    this.damageBlur = 0;
    this.money = 500;
    this.totalCashEarned = 500;
    this.reputation = 0;
    this.ownedBusinesses = new Set();
    this.vehicle = null;
    this.fireCooldown = 0;
    this.walkCycle = 0;
    this.stats = {
      missionsDone: 0,
      vehiclesJacked: 0,
      maxStars: 0,
      drifts: 0,
      pursuitsEscaped: 0,
    };
  }

  awardCash(amount) {
    const val = Math.max(0, Math.round(amount));
    this.money += val;
    this.totalCashEarned += val;
    return val;
  }

  getEmpireScore() {
    return Math.round(
      this.totalCashEarned +
        this.stats.missionsDone * 1000 +
        this.reputation * 10 +
        this.stats.maxStars * 500
    );
  }

  get char() {
    return CHARACTERS[this.activeCharId];
  }

  switchCharacter() {
    this.activeCharId = this.activeCharId === 'ryan' ? 'maya' : 'ryan';
    return this.char;
  }

  jump() {
    if (!this.vehicle && this.z <= 0.1) {
      this.vz = 260;
      return true;
    }
    return false;
  }

  takeDamage(amount) {
    if (this.armour > 0) {
      const absorbed = Math.min(this.armour, amount * 0.65);
      this.armour -= absorbed;
      this.health -= amount - absorbed;
    } else {
      this.health -= amount;
    }
    this.health = Math.max(0, this.health);
    this.armour = Math.max(0, this.armour);
    if (amount > 0.2) {
      this.damageBlur = Math.min(1, this.damageBlur + Math.min(0.95, 0.38 + amount * 0.032));
    }
  }

  updateOnFoot(dt, input, world) {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    // Jump vertical arc
    if (this.z > 0 || this.vz > 0) {
      this.z += this.vz * dt;
      this.vz -= 780 * dt;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
      }
    }

    let ix = 0;
    let iy = 0;
    if (input.keys.KeyW || input.keys.ArrowUp) iy -= 1;
    if (input.keys.KeyS || input.keys.ArrowDown) iy += 1;
    if (input.keys.KeyA || input.keys.ArrowLeft) ix -= 1;
    if (input.keys.KeyD || input.keys.ArrowRight) ix += 1;

    const len = Math.hypot(ix, iy);
    if (len > 0) {
      ix /= len;
      iy /= len;
      this.walkCycle += dt * (input.keys.ShiftLeft || input.keys.ShiftRight ? 14 : 9);
    }

    const sprint = input.keys.ShiftLeft || input.keys.ShiftRight ? 1.52 : 1.0;
    const inWater = world.isWater(this.x, this.y);
    const waterSlow = inWater ? 0.55 : 1.0;
    const speed = 215 * this.char.speedMult * sprint * waterSlow;

    const targetVx = ix * speed;
    const targetVy = iy * speed;
    const accel = Math.min(1, dt * 14);
    this.vx += (targetVx - this.vx) * accel;
    this.vy += (targetVy - this.vy) * accel;

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    world.resolveCircleCollision(this, this.radius);
  }
}

export class Vehicle {
  constructor(specKey, x, y, angle = 0, color = null, isTraffic = false) {
    const spec = VEHICLE_SPECS[specKey] || VEHICLE_SPECS.coupe;
    this.id = nextId++;
    this.spec = spec;
    this.type = spec.type;
    this.category = spec.category;
    this.name = spec.name;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = angle;
    this.angularVel = 0;
    this.steerInput = 0;
    this.color = color || spec.colors[Math.floor(Math.random() * spec.colors.length)];
    this.hp = 100;
    this.nitro = 100;
    this.drifting = false;
    this.boosting = false;
    this.driver = null; // 'player' | 'traffic' | 'police' | null
    this.isTraffic = isTraffic;
    this.isPolice = spec.type === 'police';
    this.trafficDir = angle;
    this.trafficSpeed = 155 + Math.random() * 85;
    this.turnCooldown = 0;
    this.sirenPhase = Math.random() * 10;
    this.driftNotifyCooldown = 0;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  get radius() {
    return this.spec.width * 0.62;
  }

  updatePlayerDrive(dt, input, player, world, weather, particles, skidmarks, wakes) {
    const char = player.char;
    const throttle =
      (input.keys.KeyW || input.keys.ArrowUp ? 1 : 0) -
      (input.keys.KeyS || input.keys.ArrowDown ? 1 : 0);
    const steer =
      (input.keys.KeyD || input.keys.ArrowRight ? 1 : 0) -
      (input.keys.KeyA || input.keys.ArrowLeft ? 1 : 0);

    this.steerInput += (steer - this.steerInput) * Math.min(1, dt * 12);

    const handbrake = !!input.keys.Space;
    const wantBoost = !!(input.keys.ShiftLeft || input.keys.ShiftRight) && this.nitro > 4 && throttle > 0;
    this.boosting = wantBoost;

    if (wantBoost) {
      this.nitro = Math.max(0, this.nitro - dt * 34);
    } else {
      this.nitro = Math.min(100, this.nitro + dt * 14 * char.nitroRechargeMult);
    }

    const boostMult = wantBoost ? 1.38 : 1.0;
    const maxSpeed = this.spec.maxSpeed * char.driveSpeedMult * boostMult;
    const accel = this.spec.accel * char.driveAccelMult * boostMult;

    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const rx = -fy;
    const ry = fx;

    let forwardSpeed = this.vx * fx + this.vy * fy;
    let lateralSpeed = this.vx * rx + this.vy * ry;

    // Acceleration / braking
    if (throttle > 0) {
      forwardSpeed += accel * throttle * dt;
    } else if (throttle < 0) {
      if (forwardSpeed > 25) {
        forwardSpeed -= accel * 1.45 * dt;
      } else {
        forwardSpeed += accel * 0.6 * throttle * dt;
      }
    } else {
      forwardSpeed *= Math.max(0, 1 - dt * 1.35);
    }

    forwardSpeed = Math.max(-this.spec.reverseSpeed, Math.min(maxSpeed, forwardSpeed));

    // Steering scales with speed
    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 140);
    const revSign = forwardSpeed >= -10 ? 1 : -1;
    const driftTurnMult = handbrake ? 1.32 : 1.0;
    const turn = steer * this.spec.turnRate * char.handlingBonus * speedFactor * revSign * driftTurnMult;
    this.angle += turn * dt;

    // Lateral grip (reduced by handbrake & rain/hurricane!)
    const weatherGrip = this.category === 'boat' ? 1.0 : weather.getGripMultiplier();
    const baseGrip = handbrake ? this.spec.driftGrip : this.spec.grip;
    const effectiveGrip = baseGrip * weatherGrip * char.handlingBonus;

    this.drifting = handbrake && Math.abs(forwardSpeed) > 170;
    if (this.drifting) {
      forwardSpeed *= Math.max(0, 1 - dt * 0.45);
    }

    lateralSpeed *= Math.max(0, 1 - dt * effectiveGrip);

    // Reconstruct velocity in new heading
    const nfx = Math.cos(this.angle);
    const nfy = Math.sin(this.angle);
    const nrx = -nfy;
    const nry = nfx;

    this.vx = nfx * forwardSpeed + nrx * lateralSpeed;
    this.vy = nfy * forwardSpeed + nry * lateralSpeed;

    // Apply hurricane wind gusts!
    const wind = weather.getWindVector();
    if (wind.x !== 0 || wind.y !== 0) {
      const windResist = (1 / this.spec.mass) / char.handlingBonus;
      this.vx += wind.x * windResist * 0.42 * dt;
      this.vy += wind.y * windResist * 0.42 * dt;
    }

    const prevX = this.x;
    const prevY = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Water vs Land boundaries
    const inWater = world.isWater(this.x, this.y);
    if (this.category === 'boat') {
      if (!inWater) {
        this.x = prevX;
        this.y = prevY;
        this.vx *= -0.35;
        this.vy *= -0.35;
      } else if (this.speed > 45 && Math.random() < 0.7) {
        wakes.push({
          x: this.x - nfx * (this.spec.length * 0.45),
          y: this.y - nfy * (this.spec.length * 0.45),
          r: 6 + Math.random() * 5,
          life: 0.7,
          maxLife: 0.7,
        });
      }
    } else if (inWater) {
      // Land vehicles cannot drive into deep ocean
      this.x = prevX;
      this.y = prevY;
      this.vx *= -0.4;
      this.vy *= -0.4;
    }

    const impact = world.resolveCircleCollision(this, this.radius);

    // Collision damage & sparks
    if (impact > 155) {
      this.hp = Math.max(12, this.hp - Math.min(26, (impact - 140) * 0.065));
      const frontX = this.x + nfx * (this.spec.length * 0.42);
      const frontY = this.y + nfy * (this.spec.length * 0.42);
      for (let s = 0; s < 12; s++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 190;
        particles.push({
          kind: 'spark',
          x: frontX + (Math.random() - 0.5) * 14,
          y: frontY + (Math.random() - 0.5) * 14,
          z: 6 + Math.random() * 6,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          vz: 45 + Math.random() * 95,
          r: 2.2 + Math.random() * 2,
          color: Math.random() < 0.55 ? '#ff9f43' : '#ffd166',
          life: 0.32 + Math.random() * 0.22,
          maxLife: 0.54,
        });
      }
    }

    // Hood smoke when vehicle health drops below 50%
    if (this.hp < 50 && Math.random() < 0.45) {
      const hoodX = this.x + nfx * (this.spec.length * 0.3);
      const hoodY = this.y + nfy * (this.spec.length * 0.3);
      particles.push({
        kind: 'hood_smoke',
        x: hoodX + (Math.random() - 0.5) * 8,
        y: hoodY + (Math.random() - 0.5) * 8,
        z: 11,
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        vz: 28 + Math.random() * 24,
        r: 4 + Math.random() * 4.5,
        color: this.hp < 25 ? '#23272e' : '#525866',
        life: 0.95,
        maxLife: 0.95,
      });
    }

    // Drift skidmarks & tire drift smoke
    if ((this.drifting || Math.abs(lateralSpeed) > 110) && this.category !== 'boat') {
      this.driftNotifyCooldown = Math.max(0, this.driftNotifyCooldown - dt);
      const backX = this.x - nfx * (this.spec.length * 0.36);
      const backY = this.y - nfy * (this.spec.length * 0.36);
      const offset = this.spec.width * 0.34;
      skidmarks.push({
        x1: backX + nrx * offset,
        y1: backY + nry * offset,
        x2: backX - nrx * offset,
        y2: backY - nry * offset,
        angle: this.angle,
        life: 7.5,
      });
      if (Math.random() < 0.78) {
        particles.push({
          kind: 'smoke',
          x: backX + (Math.random() - 0.5) * 16,
          y: backY + (Math.random() - 0.5) * 16,
          z: 3,
          vx: (Math.random() - 0.5) * 35,
          vy: (Math.random() - 0.5) * 35,
          vz: 16 + Math.random() * 18,
          r: 5 + Math.random() * 5,
          color: '#cbd5e1',
          life: 0.55,
          maxLife: 0.55,
        });
      }
    }

    if (wantBoost) {
      const exhaustX = this.x - nfx * (this.spec.length * 0.5);
      const exhaustY = this.y - nfy * (this.spec.length * 0.5);
      particles.push({
        kind: 'nitro',
        x: exhaustX,
        y: exhaustY,
        z: 5,
        vx: -nfx * 130 + (Math.random() - 0.5) * 40,
        vy: -nfy * 130 + (Math.random() - 0.5) * 40,
        vz: 8,
        r: 4.5 + Math.random() * 3.5,
        color: Math.random() < 0.5 ? '#ff7a18' : '#00f0ff',
        life: 0.25,
        maxLife: 0.25,
      });
    }

    return impact;
  }
}

export class Pedestrian {
  constructor(x, y) {
    this.id = nextId++;
    this.x = x;
    this.y = y;
    this.angle = Math.random() * Math.PI * 2;
    this.speed = 42 + Math.random() * 26;
    this.hp = 35;
    this.alive = true;
    this.panicTimer = 0;
    this.turnTimer = 2 + Math.random() * 4;
    const outfits = ['#ff2e93', '#00f0ff', '#8b5cf6', '#ff7a18', '#e2e8f0', '#38f8a8'];
    this.color = outfits[Math.floor(Math.random() * outfits.length)];
  }
}

export class WorldPopulation {
  constructor(world) {
    this.world = world;
    this.vehicles = [];
    this.pedestrians = [];
    this.lootDrops = [];
    this.projectiles = [];
    this.particles = [];
    this.skidmarks = [];
    this.wakes = [];
    this.policeTimer = 0;

    this._seedInitialEntities();
  }

  _seedInitialEntities() {
    // Seed parked/hero vehicles across all 5 districts + speedboats along Neon Bay piers
    const heroSpawns = [
      // Player starts in Neon Bay with an old beater car right beside spawn (1120, 2680)
      { type: 'beater', x: 1065, y: 2745, angle: 0, color: '#64748b' },
      { type: 'coupe', x: 930, y: 2785, angle: 0, color: PALETTE.pink },
      { type: 'moto', x: 1240, y: 2785, angle: -0.3, color: PALETTE.cyan },
      { type: 'supercar', x: 1180, y: 2490, angle: Math.PI, color: PALETTE.cyan },
      // Speedboats moored at Neon Bay & Iron Harbour piers
      { type: 'boat', x: 735, y: 3180, angle: Math.PI * 0.5, color: PALETTE.cyan },
      { type: 'boat', x: 1555, y: 3190, angle: 0.2, color: PALETTE.pink },
      { type: 'boat', x: 2435, y: 3175, angle: -0.2, color: '#f8fafc' },
      { type: 'boat', x: 3685, y: 3185, angle: 0, color: PALETTE.orange },
      // Crown Heights
      { type: 'supercar', x: 780, y: 410, angle: 0, color: PALETTE.purple },
      { type: 'coupe', x: 1350, y: 920, angle: Math.PI * 0.5, color: PALETTE.cyan },
      // Downtown Solara
      { type: 'supercar', x: 2440, y: 1980, angle: 0, color: PALETTE.pink },
      { type: 'moto', x: 2630, y: 1500, angle: Math.PI * 0.5, color: PALETTE.orange },
      // Iron Harbour
      { type: 'truck', x: 3720, y: 1980, angle: 0 },
      { type: 'muscle', x: 4240, y: 2460, angle: -Math.PI * 0.5, color: PALETTE.orange },
      // Dust Valley
      { type: 'moto', x: 3680, y: 920, angle: 0, color: PALETTE.orange },
      { type: 'muscle', x: 4280, y: 420, angle: Math.PI, color: PALETTE.pink },
    ];

    for (const s of heroSpawns) {
      this.vehicles.push(new Vehicle(s.type, s.x, s.y, s.angle, s.color, false));
    }

    // Seed ambient traffic cars
    const trafficTypes = ['coupe', 'coupe', 'muscle', 'moto', 'supercar', 'truck'];
    for (let i = 0; i < 24; i++) {
      const horiz = i % 2 === 0;
      let x, y, angle;
      if (horiz) {
        y = ROAD_Y[Math.floor(Math.random() * (ROAD_Y.length - 1))] + (Math.random() < 0.5 ? 20 : -20);
        x = 300 + Math.random() * 4400;
        angle = y % 40 < 25 ? 0 : Math.PI;
      } else {
        x = ROAD_X[Math.floor(Math.random() * ROAD_X.length)] + (Math.random() < 0.5 ? 20 : -20);
        y = 250 + Math.random() * 2450;
        angle = x % 40 < 25 ? Math.PI * 0.5 : -Math.PI * 0.5;
      }
      if (!this.world.isWater(x, y)) {
        const type = trafficTypes[Math.floor(Math.random() * trafficTypes.length)];
        this.vehicles.push(new Vehicle(type, x, y, angle, null, true));
      }
    }

    // Seed ambient pedestrians
    for (let i = 0; i < 65; i++) {
      const px = 280 + Math.random() * 4400;
      const py = 260 + Math.random() * 2650;
      if (!this.world.isWater(px, py) && !this.world._overlapsBuilding(px - 12, py - 12, 24, 24, 6)) {
        this.pedestrians.push(new Pedestrian(px, py));
      }
    }
  }

  spawnPolice(player, wantedStars) {
    const activePolice = this.vehicles.filter((v) => v.isPolice).length;
    const cap = Math.min(7, wantedStars + 1);
    if (activePolice >= cap) return;

    for (let tries = 0; tries < 10; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 620 + Math.random() * 260;
      const sx = player.x + Math.cos(ang) * dist;
      const sy = player.y + Math.sin(ang) * dist;
      if (
        sx > 80 &&
        sx < this.world.width - 80 &&
        sy > 80 &&
        sy < 2850 &&
        !this.world.isWater(sx, sy) &&
        !this.world._overlapsBuilding(sx - 35, sy - 35, 70, 70, 12)
      ) {
        const cop = new Vehicle('police', sx, sy, Math.atan2(player.y - sy, player.x - sx), null, false);
        cop.driver = 'police';
        this.vehicles.push(cop);
        break;
      }
    }
  }

  update(dt, player, weather, wantedStars, audio, onHitPlayer) {
    const { nightGlow } = weather.getLighting();
    const isRain = weather.rainIntensity > 0.4;

    // 1. Update vehicles (traffic + police AI + empty damping)
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v === player.vehicle) continue;

      if (v.isPolice && v.driver === 'police') {
        v.sirenPhase += dt * 9;
        const dx = player.x - v.x;
        const dy = player.y - v.y;
        const dist = Math.hypot(dx, dy);

        if (wantedStars <= 0 && dist > 900) {
          this.vehicles.splice(i, 1);
          continue;
        }

        if (wantedStars > 0) {
          const targetAng = Math.atan2(dy, dx);
          let diff = targetAng - v.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          v.angle += Math.max(-2.7 * dt, Math.min(2.7 * dt, diff * 4.5 * dt));

          const targetSpeed = dist > 95 ? 360 + wantedStars * 42 : 120;
          const curSpeed = v.speed;
          const nextSpeed = curSpeed + (targetSpeed - curSpeed) * Math.min(1, dt * 3.5);
          v.vx = Math.cos(v.angle) * nextSpeed;
          v.vy = Math.sin(v.angle) * nextSpeed;
          v.x += v.vx * dt;
          v.y += v.vy * dt;

          if (this.world.isWater(v.x, v.y)) {
            v.x -= v.vx * dt * 1.4;
            v.y -= v.vy * dt * 1.4;
            v.angle += 1.4;
          }
          this.world.resolveCircleCollision(v, v.radius);

          if (dist < 420 && audio) {
            audio.pulseSiren(performance.now() * 0.001);
          }

          // Ram/tackle damage when police catch player
          const hitRadius = player.vehicle ? v.radius + player.vehicle.radius : v.radius + player.radius;
          if (dist < hitRadius + 4) {
            onHitPlayer(player.vehicle ? 6 * dt * 5 : 18 * dt * 4);
            // Push apart
            const nx = dx / (dist || 1);
            const ny = dy / (dist || 1);
            v.x -= nx * 12;
            v.y -= ny * 12;
          }
        } else {
          v.vx *= Math.max(0, 1 - dt * 3);
          v.vy *= Math.max(0, 1 - dt * 3);
          v.x += v.vx * dt;
          v.y += v.vy * dt;
        }
        continue;
      }

      if (v.isTraffic && v.driver !== 'player') {
        // Day/night traffic pacing
        const activity = nightGlow > 0.65 ? 0.8 : 1.05;
        const speed = v.trafficSpeed * activity;
        v.turnCooldown = Math.max(0, v.turnCooldown - dt);

        // Gently turn at road intersections
        if (v.turnCooldown <= 0) {
          for (const rx of ROAD_X) {
            for (const ry of ROAD_Y) {
              if (Math.hypot(v.x - rx, v.y - ry) < 22 && Math.random() < 0.35) {
                const turns = [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5];
                v.angle = turns[Math.floor(Math.random() * turns.length)];
                v.turnCooldown = 2.4;
                break;
              }
            }
          }
        }

        // Slow/stop if player is directly ahead
        const distToPlayer = Math.hypot(player.x - v.x, player.y - v.y);
        const factor = distToPlayer < 105 ? 0.15 : 1.0;

        v.vx = Math.cos(v.angle) * speed * factor;
        v.vy = Math.sin(v.angle) * speed * factor;
        v.x += v.vx * dt;
        v.y += v.vy * dt;

        // Wrap / reverse at city edges or water
        if (
          v.x < 120 ||
          v.x > this.world.width - 120 ||
          v.y < 120 ||
          v.y > 2860 ||
          this.world.isWater(v.x, v.y)
        ) {
          v.angle += Math.PI;
          v.x += Math.cos(v.angle) * 28;
          v.y += Math.sin(v.angle) * 28;
        }
        if (this.world.resolveCircleCollision(v, v.radius) > 20) {
          v.angle += Math.PI * 0.5;
        }
      } else {
        // Parked empty vehicle slows down
        v.vx *= Math.max(0, 1 - dt * 2.8);
        v.vy *= Math.max(0, 1 - dt * 2.8);
        v.x += v.vx * dt;
        v.y += v.vy * dt;
        this.world.resolveCircleCollision(v, v.radius);
      }
    }

    // 2. Pedestrians (fewer outdoors in heavy storm, lively in Neon Bay at night)
    for (const p of this.pedestrians) {
      if (!p.alive) continue;
      p.panicTimer = Math.max(0, p.panicTimer - dt);
      p.turnTimer -= dt;
      if (p.turnTimer <= 0) {
        p.angle += (Math.random() - 0.5) * 2.2;
        p.turnTimer = 2 + Math.random() * 4;
      }

      const speedMult = (p.panicTimer > 0 ? 2.4 : 1.0) * (isRain ? 1.25 : 1.0);
      const nx = p.x + Math.cos(p.angle) * p.speed * speedMult * dt;
      const ny = p.y + Math.sin(p.angle) * p.speed * speedMult * dt;
      if (
        nx < 60 ||
        nx > this.world.width - 60 ||
        ny < 60 ||
        ny > 2940 ||
        this.world.isWater(nx, ny) ||
        this.world._overlapsBuilding(nx - 10, ny - 10, 20, 20, 4)
      ) {
        p.angle += Math.PI * 0.75;
      } else {
        p.x = nx;
        p.y = ny;
      }

      // Vehicle hit check
      if (player.vehicle && player.vehicle.speed > 135) {
        const d = Math.hypot(p.x - player.vehicle.x, p.y - player.vehicle.y);
        if (d < player.vehicle.radius + 11) {
          p.alive = false;
          this.lootDrops.push({ x: p.x, y: p.y, amount: 35 + Math.floor(Math.random() * 65), life: 25 });
          for (let k = 0; k < 8; k++) {
            this.particles.push({
              x: p.x,
              y: p.y,
              vx: (Math.random() - 0.5) * 140,
              vy: (Math.random() - 0.5) * 140,
              r: 3 + Math.random() * 3,
              color: PALETTE.pink,
              life: 0.35,
              maxLife: 0.35,
            });
          }
          onHitPlayer(0, true); // signal pedestrian hit -> wanted heat
        }
      }
    }

    // 3. Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const b = this.projectiles[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      let hit = b.life <= 0;
      if (!hit && this.world._overlapsBuilding(b.x - 2, b.y - 2, 4, 4, 0)) {
        hit = true;
      }

      if (!hit && b.fromPlayer) {
        for (const p of this.pedestrians) {
          if (p.alive && Math.hypot(b.x - p.x, b.y - p.y) < 14) {
            p.hp -= 40;
            p.panicTimer = 5;
            if (p.hp <= 0) {
              p.alive = false;
              this.lootDrops.push({ x: p.x, y: p.y, amount: 30 + Math.floor(Math.random() * 70), life: 25 });
            }
            hit = true;
            onHitPlayer(0, true);
            break;
          }
        }
      }

      if (hit) {
        this.particles.push({
          x: b.x,
          y: b.y,
          vx: 0,
          vy: 0,
          r: 6,
          color: b.color,
          life: 0.16,
          maxLife: 0.16,
        });
        this.projectiles.splice(i, 1);
      }
    }

    // 4. Particles, skidmarks, wakes & loot decay
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (typeof pt.vz === 'number') {
        pt.z = (pt.z || 4) + pt.vz * dt;
        if (pt.kind === 'spark') {
          pt.vz -= 290 * dt;
          if (pt.z < 1) {
            pt.z = 1;
            pt.vz *= -0.45;
          }
        }
      }
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.skidmarks.length - 1; i >= 0; i--) {
      this.skidmarks[i].life -= dt;
      if (this.skidmarks[i].life <= 0) this.skidmarks.splice(i, 1);
    }
    for (let i = this.wakes.length - 1; i >= 0; i--) {
      this.wakes[i].life -= dt;
      this.wakes[i].r += dt * 18;
      if (this.wakes[i].life <= 0) this.wakes.splice(i, 1);
    }
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      this.lootDrops[i].life -= dt;
      if (this.lootDrops[i].life <= 0) this.lootDrops.splice(i, 1);
    }

    // 5. Police wave spawning when wanted
    if (wantedStars > 0) {
      this.policeTimer -= dt;
      if (this.policeTimer <= 0) {
        this.spawnPolice(player, wantedStars);
        this.policeTimer = Math.max(2.2, 6.5 - wantedStars * 0.9);
      }
    }
  }
}
