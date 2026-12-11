import { WORLD_WIDTH, WORLD_HEIGHT, BUSINESSES, getDistrictAt } from './config.js';
import { audio } from './audio.js';
import { WeatherSystem } from './weather.js';
import { World } from './world.js';
import { Player, WorldPopulation } from './entities.js';
import { MissionManager, MISSION_CATALOG } from './missions.js';
import { SocialFeed } from './social.js';
import { Camera, Renderer } from './renderer.js';
import { UIManager } from './ui.js';

const canvas = document.getElementById('gameCanvas');
const damageVignette = document.getElementById('damage-vignette');
const minimapCanvas = document.getElementById('minimapCanvas');
const fullMapCanvas = document.getElementById('fullMapCanvas');

const world = new World();
const weather = new WeatherSystem();
const player = new Player(1120, 2680); // Starts in Neon Bay with $500 and Old Solara Sedan nearby
const pop = new WorldPopulation(world);
const missions = new MissionManager();
const social = new SocialFeed();
const cam = new Camera();
const renderer = new Renderer(canvas, minimapCanvas, fullMapCanvas);
const ui = new UIManager();

const input = {
  keys: {},
  mouseScreen: { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 },
  mouseDown: false,
};

const gameState = {
  started: false,
  dead: false,
  wantedStars: 0,
  wantedHeat: 0,
  wantedCooldown: 0,
  peakPursuitStars: 0,
  businessTimer: 12,
  lastTime: performance.now(),
};

const savedQuality = localStorage.getItem('nh_quality');
if (savedQuality && ['low', 'medium', 'high'].includes(savedQuality)) {
  renderer.setQuality(savedQuality);
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  renderer.resize(canvas.width, canvas.height, cam);
}
window.addEventListener('resize', resize);
resize();

function refreshPhoneIfOpen() {
  if (ui.phoneOpen) {
    ui.renderPhone({ player, missions, social, weather, quality: renderer.quality });
  }
}

function toggleCameraMode() {
  const mode = cam.toggleMode();
  audio.playClick();
  const label = mode === 'chase' ? 'SHOULDER' : 'TACTICAL';
  const el = document.getElementById('hud-cam-mode');
  if (el) el.textContent = label;
  ui.showBanner(`CAMERA: ${mode === 'chase' ? 'OVER-THE-SHOULDER / CHASE' : 'ELEVATED TACTICAL'}`);
}

function addHeat(points) {
  const scaled = points * player.char.heatGainMult;
  gameState.wantedHeat = Math.min(500, gameState.wantedHeat + scaled);
  const newStars = Math.min(5, Math.ceil(gameState.wantedHeat / 95));
  if (newStars > gameState.wantedStars) {
    gameState.wantedStars = newStars;
    gameState.peakPursuitStars = Math.max(gameState.peakPursuitStars, newStars);
    player.stats.maxStars = Math.max(player.stats.maxStars, newStars);
    const d = getDistrictAt(player.x, player.y);
    social.onWantedChanged(newStars, d.name);
    ui.showBanner(`WANTED LEVEL ${'★'.repeat(newStars)}`);
  }
  gameState.wantedCooldown = 0;
}

function findNearestVehicle(maxDist = 85) {
  let best = null;
  let bestDist = maxDist;
  for (const v of pop.vehicles) {
    if (v === player.vehicle) continue;
    const d = Math.hypot(v.x - player.x, v.y - player.y);
    if (d < bestDist) {
      bestDist = d;
      best = v;
    }
  }
  return best;
}

function findNearestMission(maxDist = 85) {
  if (missions.active) return null;
  for (const m of MISSION_CATALOG) {
    if (!missions.isUnlocked(m, player.reputation)) continue;
    const d = Math.hypot(m.start.x - player.x, m.start.y - player.y);
    if (d <= maxDist) return m;
  }
  return null;
}

function findNearestBuyableBusiness(maxDist = 85) {
  for (const b of BUSINESSES) {
    if (player.ownedBusinesses.has(b.id)) continue;
    const d = Math.hypot(b.pos.x - player.x, b.pos.y - player.y);
    if (d <= maxDist) return b;
  }
  return null;
}

function buyBusinessById(bizId) {
  const biz = BUSINESSES.find((b) => b.id === bizId);
  if (!biz) return;
  if (player.ownedBusinesses.has(biz.id)) {
    ui.showBanner(`YOU ALREADY OWN ${biz.name.toUpperCase()}`);
    return;
  }
  if (player.money < biz.cost) {
    ui.showBanner(`NEED $${biz.cost.toLocaleString()} TO BUY ${biz.name.toUpperCase()}`);
    return;
  }
  player.money -= biz.cost;
  player.ownedBusinesses.add(biz.id);
  player.reputation += biz.repReward;
  audio.playCash();
  social.onBusinessPurchased(biz, player.char.name);
  ui.showBanner(`EMPIRE EXPANDED: ${biz.name.toUpperCase()} (+$${biz.incomePerTick}/12s)`);
  if (ui.phoneOpen) ui.renderPhone({ player, missions, social, weather });
}

function toggleEnterExitVehicle() {
  if (player.vehicle) {
    const v = player.vehicle;
    v.driver = null;
    const sideAngle = v.angle - Math.PI * 0.5;
    player.x = v.x + Math.cos(sideAngle) * 34;
    player.y = v.y + Math.sin(sideAngle) * 34;
    player.vx = 0;
    player.vy = 0;
    player.vehicle = null;
    audio.playClick();
    return;
  }

  const near = findNearestVehicle(85);
  if (!near) return;
  if (near.driver === 'traffic' || near.driver === 'police') {
    addHeat(near.isPolice ? 120 : 55);
  }
  near.driver = 'player';
  near.isTraffic = false;
  player.vehicle = near;
  player.stats.vehiclesJacked += 1;
  audio.playSwitch();

  if (near.category === 'boat') {
    social.onBoatBoarded();
    ui.showBanner('SPEEDBOAT CAPTURED — OPEN SEA!');
  } else if (near.isPolice) {
    addHeat(95);
    ui.showBanner('POLICE INTERCEPTOR HIJACKED!');
  }
}

function fireWeapon() {
  if (!gameState.started || gameState.dead || ui.phoneOpen || ui.mapOpen) return;
  if (player.vehicle || player.fireCooldown > 0) return;

  player.fireCooldown = 0.22;
  const speed = 780;
  const ang = player.aimAngle;
  pop.projectiles.push({
    x: player.x + Math.cos(ang) * 18,
    y: player.y + Math.sin(ang) * 18,
    vx: Math.cos(ang) * speed,
    vy: Math.sin(ang) * speed,
    color: player.char.accent,
    life: 0.72,
    fromPlayer: true,
  });
  audio.playShot();
}

function startMissionById(id) {
  const res = missions.startMission(id, player.reputation, {
    onSetHeat: (stars) => addHeat(stars * 95),
    onSetTime: (hour) => {
      weather.timeOfDay = hour;
    },
    onForceWeather: (wIdx) => {
      const w = weather.cycleWeather(wIdx);
      social.onWeatherChanged(w);
    },
  });
  if (!res.ok) {
    if (res.reason === 'locked') {
      ui.showBanner(`LOCKED — REACH ${res.requiredRep} REP TO UNLOCK`);
    }
    return;
  }
  const m = res.mission;
  missions.waypoint = null;
  audio.playClick();
  cam.triggerDramaticZoom(0.36, 0.95);
  ui.showBanner(`CONTRACT STARTED: ${m.title.toUpperCase()}`);
  if (ui.phoneOpen) ui.togglePhone(false);
}

function handleInteract() {
  const nearBiz = findNearestBuyableBusiness(85);
  if (nearBiz) {
    buyBusinessById(nearBiz.id);
    return;
  }
  const nearMission = findNearestMission(85);
  if (nearMission) {
    startMissionById(nearMission.id);
  }
}

function respawnPlayer() {
  gameState.dead = false;
  gameState.wantedStars = 0;
  gameState.wantedHeat = 0;
  gameState.wantedCooldown = 0;
  gameState.peakPursuitStars = 0;
  player.health = 100;
  player.armour = 60;
  player.damageBlur = 0;
  canvas.style.filter = 'none';
  if (damageVignette) damageVignette.style.opacity = '0';
  player.vehicle = null;
  player.x = 1120;
  player.y = 2680;
  player.vx = 0;
  player.vy = 0;
  ui.hideStatusModal();
  ui.showBanner('BACK IN NEON BAY');
}

// Input Listeners
window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') {
    e.preventDefault();
    if (!gameState.started || gameState.dead) return;
    const nextChar = player.switchCharacter();
    audio.playSwitch();
    social.onSwitchCharacter(nextChar);
    ui.showBanner(`ACTIVE: ${nextChar.name.toUpperCase()} (${nextChar.perkLabel})`);
    if (ui.phoneOpen) ui.renderPhone({ player, missions, social, weather });
    return;
  }

  input.keys[e.code] = true;

  if (!gameState.started) {
    if (e.code === 'Enter' || e.code === 'Space') {
      startGame();
    }
    return;
  }
  if (gameState.dead) return;

  if (e.code === 'KeyP') {
    if (ui.mapOpen) ui.toggleMap(false);
    const open = ui.togglePhone();
    audio.playClick();
    if (open) refreshPhoneIfOpen();
  } else if (e.code === 'KeyM') {
    if (ui.phoneOpen) ui.togglePhone(false);
    ui.toggleMap();
    audio.playClick();
  } else if (e.code === 'KeyV') {
    toggleCameraMode();
  } else if (e.code === 'KeyE') {
    toggleEnterExitVehicle();
  } else if (e.code === 'KeyF') {
    handleInteract();
  } else if (e.code === 'Space' && !player.vehicle) {
    player.jump();
  }
});

window.addEventListener('keyup', (e) => {
  input.keys[e.code] = false;
});

canvas.addEventListener('mousemove', (e) => {
  input.mouseScreen.x = e.clientX;
  input.mouseScreen.y = e.clientY;
});

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  audio.unlock();
  input.mouseDown = true;
  fireWeapon();
});

window.addEventListener('mouseup', () => {
  input.mouseDown = false;
});

window.addEventListener(
  'wheel',
  (e) => {
    if (!gameState.started || ui.mapOpen || ui.phoneOpen) return;
    cam.adjustZoom(e.deltaY);
  },
  { passive: true }
);

function startGame() {
  if (gameState.started) return;
  audio.unlock();
  gameState.started = true;
  ui.showHUD();
  ui.showBanner('SOLARA CITY · $500 & OLD SEDAN READY');
}

ui.bindEvents({
  onStart: startGame,
  onRespawn: respawnPlayer,
  onSwitchChar: () => {
    if (!gameState.started || gameState.dead) return;
    const nextChar = player.switchCharacter();
    audio.playSwitch();
    social.onSwitchCharacter(nextChar);
    ui.showBanner(`ACTIVE: ${nextChar.name.toUpperCase()} (${nextChar.perkLabel})`);
    if (ui.phoneOpen) refreshPhoneIfOpen();
  },
  onToggleCamera: undefined,
  onToggleCam: toggleCameraMode,
  onTogglePhone: (force) => {
    const open = ui.togglePhone(force);
    audio.playClick();
    if (open) refreshPhoneIfOpen();
  },
  onToggleMap: (force) => {
    ui.toggleMap(force);
    audio.playClick();
  },
  onToggleAudio: () => audio.toggle(),
  onSetWaypoint: (wx, wy) => {
    missions.waypoint = {
      x: Math.max(40, Math.min(WORLD_WIDTH - 40, wx)),
      y: Math.max(40, Math.min(WORLD_HEIGHT - 40, wy)),
    };
    audio.playClick();
    ui.showBanner('GPS WAYPOINT SET');
    if (ui.mapOpen) ui.toggleMap(false);
  },
  onStartMission: startMissionById,
  onBuyBusiness: buyBusinessById,
  onRefreshPhone: () => ui.renderPhone({ player, missions, social, weather, quality: renderer.quality }),
  onCycleWeather: () => {
    const next = weather.cycleWeather();
    social.onWeatherChanged(next);
    ui.showBanner(`WEATHER: ${next.label}`);
    refreshPhoneIfOpen();
  },
  onSetQuality: (level) => {
    renderer.setQuality(level);
    localStorage.setItem('nh_quality', level);
    audio.playClick();
    ui.showBanner(`GRAPHICS QUALITY: ${level.toUpperCase()}`);
    refreshPhoneIfOpen();
  },
  onMissionModalClose: () => {
    audio.playClick();
  },
});

function update(dt) {
  const weatherChanged = weather.update(dt, gameState.started ? audio : null);
  if (weatherChanged && gameState.started) {
    social.onWeatherChanged(weatherChanged);
    ui.showBanner(`WEATHER SHIFT: ${weatherChanged.label}`);
  }

  if (!gameState.started) {
    const t = performance.now() * 0.00025;
    cam.x = 1220 + Math.cos(t) * 240;
    cam.y = 2620 + Math.sin(t) * 140;
    cam.threeCam.position.set(cam.x, 260, cam.y + 220);
    cam.threeCam.lookAt(cam.x, 12, cam.y);
    return;
  }

  if (gameState.dead) return;

  // Passive Empire Business Income every 12s
  if (player.ownedBusinesses.size > 0) {
    gameState.businessTimer -= dt;
    if (gameState.businessTimer <= 0) {
      gameState.businessTimer = 12;
      const income = BUSINESSES.reduce(
        (sum, b) => sum + (player.ownedBusinesses.has(b.id) ? b.incomePerTick : 0),
        0
      );
      if (income > 0) {
        player.awardCash(income);
        ui.showMoneyDelta(income);
        audio.playCash();
      }
    }
  }

  // Aim calculation
  const worldMouse = cam.screenToWorld(input.mouseScreen.x, input.mouseScreen.y, canvas.width, canvas.height);
  player.aimAngle = Math.atan2(worldMouse.y - player.y, worldMouse.x - player.x);

  if (input.mouseDown) {
    fireWeapon();
  }

  // Player / Vehicle physics
  if (player.vehicle) {
    const v = player.vehicle;
    const impact = v.updatePlayerDrive(
      dt,
      input,
      player,
      world,
      weather,
      pop.particles,
      pop.skidmarks,
      pop.wakes
    );
    player.x = v.x;
    player.y = v.y;
    if (v.boosting && Math.random() < 0.12) audio.playNitro();
    if (impact > 260) {
      audio.playCrash();
      player.takeDamage(Math.min(18, (impact - 250) * 0.035));
    }
    if (v.drifting && v.driftNotifyCooldown <= 0) {
      v.driftNotifyCooldown = 12;
      player.stats.drifts += 1;
    }
  } else {
    player.updateOnFoot(dt, input, world);
  }

  // Loot pickup
  for (let i = pop.lootDrops.length - 1; i >= 0; i--) {
    const drop = pop.lootDrops[i];
    if (Math.hypot(player.x - drop.x, player.y - drop.y) < 34) {
      player.awardCash(drop.amount);
      ui.showMoneyDelta(drop.amount);
      audio.playCash();
      pop.lootDrops.splice(i, 1);
    }
  }

  // Population & Police AI
  pop.update(dt, player, weather, gameState.wantedStars, audio, (dmg, causeHeat) => {
    if (dmg > 0) player.takeDamage(dmg);
    if (causeHeat) addHeat(48);
  });

  // Wanted evasion cooldown & Pursuit Escape Rewards
  if (gameState.wantedStars > 0) {
    const nearestCopDist = pop.vehicles
      .filter((v) => v.isPolice)
      .reduce((min, c) => Math.min(min, Math.hypot(c.x - player.x, c.y - player.y)), 9999);

    if (nearestCopDist > 520) {
      gameState.wantedCooldown += dt * player.char.heatDecayMult;
      if (gameState.wantedCooldown > 7.5) {
        gameState.wantedHeat = Math.max(0, gameState.wantedHeat - dt * 28 * player.char.heatDecayMult);
        const starsNow = Math.ceil(gameState.wantedHeat / 95);
        if (starsNow < gameState.wantedStars) {
          gameState.wantedStars = starsNow;
          if (starsNow === 0) {
            const escapedStars = Math.max(1, gameState.peakPursuitStars);
            const repGain = escapedStars * 35;
            const cashBonus = escapedStars * 150;
            player.reputation += repGain;
            player.awardCash(cashBonus);
            player.stats.pursuitsEscaped += 1;
            gameState.peakPursuitStars = 0;
            audio.playCash();
            social.onPursuitEscaped(escapedStars, repGain);
            ui.showMoneyDelta(cashBonus);
            ui.showBanner(`PURSUIT EVADED! +${repGain} REP · +$${cashBonus}`);
          }
        }
      }
    } else {
      gameState.wantedCooldown = 0;
    }
  }

  // Missions update
  missions.update(
    dt,
    player,
    (stars) => addHeat(stars * 95),
    (finished) => {
      const payout = player.awardCash(finished.basePayout * player.char.payoutMult);
      player.reputation += finished.rep;
      player.stats.missionsDone += 1;
      player.armour = Math.min(100, player.armour + 25);
      audio.playCash();
      cam.triggerDramaticZoom(0.4, 1.05);
      ui.showMoneyDelta(payout);
      ui.showMissionCompleteModal(finished, payout, player);
      social.onMissionComplete(finished, payout, player.char.name);
      if (ui.phoneOpen) ui.renderPhone({ player, missions, social, weather });
    },
    (failed, reason) => {
      ui.showBanner(`MISSION FAILED: ${failed.title.toUpperCase()} (${reason})`, 3.5);
    }
  );

  // Clear custom waypoint when reached
  if (missions.waypoint && Math.hypot(player.x - missions.waypoint.x, player.y - missions.waypoint.y) < 75) {
    missions.waypoint = null;
    ui.showBanner('WAYPOINT REACHED');
  }

  // Death / Busted check
  if (player.health <= 0) {
    gameState.dead = true;
    const fine = Math.min(player.money, 250);
    player.money -= fine;
    ui.showStatusModal(
      gameState.wantedStars > 0 ? 'BUSTED' : 'GAME OVER',
      `Solara PD & trauma recovery cost $${fine}. Review your Empire Report below.`,
      player
    );
  }

  // Smooth decay & application of Damage Blur + Crimson Hit Vignette
  player.damageBlur = Math.max(0, player.damageBlur - dt * 1.15);
  const lowHpPulse = player.health > 0 && player.health < 25 ? 0.14 + Math.sin(performance.now() * 0.006) * 0.07 : 0;
  const totalBlur = Math.min(1, player.damageBlur + lowHpPulse);
  canvas.style.filter = totalBlur > 0.015 ? `blur(${(totalBlur * 5.5).toFixed(2)}px)` : 'none';
  if (damageVignette) {
    damageVignette.style.opacity = (totalBlur * 0.85).toFixed(3);
  }

  cam.update(dt, player);

  // Contextual prompt
  let promptText = '';
  const nearBiz = findNearestBuyableBusiness(85);
  const nearMission = findNearestMission(85);
  if (nearBiz) {
    promptText = `Press F to buy ${nearBiz.name} ($${nearBiz.cost.toLocaleString()} · +$${nearBiz.incomePerTick}/12s)`;
  } else if (nearMission) {
    promptText = `Press F to start "${nearMission.title}" ($${Math.round(nearMission.basePayout * player.char.payoutMult).toLocaleString()})`;
  } else if (!player.vehicle) {
    const nearVeh = findNearestVehicle(85);
    if (nearVeh) {
      promptText = `Press E to ${nearVeh.category === 'boat' ? 'board' : 'enter'} ${nearVeh.name}`;
    }
  }

  ui.updateHUD(dt, {
    player,
    weather,
    wantedStars: gameState.wantedStars,
    wantedCooldown: gameState.wantedCooldown,
    missions,
    promptText,
  });
}

function loop(nowMs) {
  const dt = Math.min(0.05, (nowMs - gameState.lastTime) * 0.001);
  gameState.lastTime = nowMs;
  const nowSec = nowMs * 0.001;

  update(dt);

  renderer.renderWorld({
    world,
    weather,
    player,
    pop,
    missions,
    cam,
    mouseScreen: gameState.started ? input.mouseScreen : null,
    now: nowSec,
  });

  if (gameState.started) {
    renderer.renderMinimap(world, player, pop, missions);
    if (ui.mapOpen) {
      renderer.renderFullMap(world, player, pop, missions);
    }
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
