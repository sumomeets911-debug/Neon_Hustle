import { DISTRICTS, BUSINESSES, WORLD_WIDTH, WORLD_HEIGHT, getDistrictAt } from './config.js';
import { MISSION_CATALOG } from './missions.js';
import { TOP_HUSTLERS } from './social.js';

export class UIManager {
  constructor() {
    this.hud = document.getElementById('hud');
    this.districtEl = document.getElementById('hud-district');
    this.envEl = document.getElementById('hud-env');
    this.objWrap = document.getElementById('hud-objective');
    this.objTitle = document.getElementById('hud-objective-title');
    this.objSub = document.getElementById('hud-objective-sub');

    this.charAvatar = document.getElementById('hud-char-avatar');
    this.charName = document.getElementById('hud-char-name');
    this.charPerk = document.getElementById('hud-char-perk');
    this.moneyEl = document.getElementById('hud-money');
    this.moneyDeltaEl = document.getElementById('money-delta');
    this.empireScoreEl = document.getElementById('hud-empire-score');
    this.repEl = document.getElementById('hud-rep');
    this.starsWrap = document.getElementById('hud-stars');
    this.wantedStateEl = document.getElementById('hud-wanted-state');

    this.barHealth = document.getElementById('bar-health');
    this.valHealth = document.getElementById('val-health');
    this.barArmour = document.getElementById('bar-armour');
    this.valArmour = document.getElementById('val-armour');
    this.vehicleHud = document.getElementById('vehicle-hud');
    this.vehName = document.getElementById('veh-name');
    this.vehSpeed = document.getElementById('veh-speed');
    this.barNitro = document.getElementById('bar-nitro');

    this.interactPrompt = document.getElementById('interact-prompt');
    this.bannerToast = document.getElementById('banner-toast');
    this.bannerTimer = 0;
    this.moneyDeltaTimer = 0;

    this.mapOverlay = document.getElementById('map-overlay');
    this.fullMapCanvas = document.getElementById('fullMapCanvas');
    this.phoneOverlay = document.getElementById('phone-overlay');
    this.phoneBody = document.getElementById('phone-body');
    this.phoneClock = document.getElementById('phone-clock');
    this.phoneSubhead = document.getElementById('phone-subhead');
    this.phoneTab = 'missions';
    this.phoneOpen = false;
    this.mapOpen = false;
  }

  bindEvents(handlers) {
    document.getElementById('btn-start-game').addEventListener('click', handlers.onStart);
    document.getElementById('btn-respawn').addEventListener('click', handlers.onRespawn);
    document.getElementById('btn-mc-continue').addEventListener('click', () => {
      this.hideMissionCompleteModal();
      if (handlers.onMissionModalClose) handlers.onMissionModalClose();
    });
    document.getElementById('btn-switch-char').addEventListener('click', handlers.onSwitchChar);
    document.getElementById('btn-toggle-cam').addEventListener('click', handlers.onToggleCam);
    document.getElementById('btn-open-phone').addEventListener('click', () => handlers.onTogglePhone());
    document.getElementById('btn-close-phone').addEventListener('click', () => handlers.onTogglePhone(false));
    document.getElementById('btn-open-map').addEventListener('click', () => handlers.onToggleMap());
    document.getElementById('btn-close-map').addEventListener('click', () => handlers.onToggleMap(false));
    document.getElementById('btn-toggle-audio').addEventListener('click', (e) => {
      const on = handlers.onToggleAudio();
      e.currentTarget.textContent = on ? '🔊 Audio' : '🔇 Muted';
    });

    this.fullMapCanvas.addEventListener('click', (e) => {
      const rect = this.fullMapCanvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      handlers.onSetWaypoint(nx * WORLD_WIDTH, ny * WORLD_HEIGHT);
    });

    document.querySelectorAll('.phone-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.phoneTab = btn.dataset.tab;
        document.querySelectorAll('.phone-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        handlers.onRefreshPhone();
      });
    });

    this.phoneBody.addEventListener('click', (e) => {
      const startBtn = e.target.closest('[data-start-mission]');
      if (startBtn) {
        handlers.onStartMission(startBtn.dataset.startMission);
        return;
      }
      const buyBtn = e.target.closest('[data-buy-business]');
      if (buyBtn) {
        handlers.onBuyBusiness(buyBtn.dataset.buyBusiness);
        return;
      }
      const wpBizBtn = e.target.closest('[data-waypoint-biz]');
      if (wpBizBtn) {
        const b = BUSINESSES.find((x) => x.id === wpBizBtn.dataset.waypointBiz);
        if (b) handlers.onSetWaypoint(b.pos.x, b.pos.y);
        return;
      }
      const wpBtn = e.target.closest('[data-waypoint-district]');
      if (wpBtn) {
        const d = DISTRICTS.find((x) => x.id === wpBtn.dataset.waypointDistrict);
        if (d) handlers.onSetWaypoint(d.labelPos.x, d.labelPos.y);
        return;
      }
      if (e.target.closest('[data-open-fullmap]')) {
        handlers.onToggleMap(true);
        return;
      }
      if (e.target.closest('[data-cycle-weather]')) {
        handlers.onCycleWeather();
        return;
      }
      const qualBtn = e.target.closest('[data-quality]');
      if (qualBtn && handlers.onSetQuality) {
        handlers.onSetQuality(qualBtn.dataset.quality);
      }
    });
  }

  showHUD() {
    document.getElementById('title-screen').classList.add('hidden');
    this.hud.classList.remove('hidden');
  }

  showBanner(text, duration = 2.8) {
    this.bannerToast.textContent = text;
    this.bannerToast.classList.remove('hidden');
    this.bannerTimer = duration;
  }

  showMoneyDelta(amount) {
    this.moneyDeltaEl.textContent = `+$${amount.toLocaleString()}`;
    this.moneyDeltaEl.classList.add('show');
    this.moneyDeltaTimer = 1.8;
  }

  togglePhone(force = null) {
    this.phoneOpen = force !== null ? force : !this.phoneOpen;
    this.phoneOverlay.classList.toggle('hidden', !this.phoneOpen);
    this.phoneOverlay.setAttribute('aria-hidden', String(!this.phoneOpen));
    return this.phoneOpen;
  }

  toggleMap(force = null) {
    this.mapOpen = force !== null ? force : !this.mapOpen;
    this.mapOverlay.classList.toggle('hidden', !this.mapOpen);
    return this.mapOpen;
  }

  _buildSummaryHTML(player, extraRows = '') {
    const district = getDistrictAt(player.x, player.y);
    return `
      <div class="summary-cell wide">
        <span>EMPIRE SCORE</span>
        <strong class="gold">${player.getEmpireScore().toLocaleString()}</strong>
      </div>
      <div class="summary-cell">
        <span>CASH</span>
        <strong class="cyan">$${Math.floor(player.money).toLocaleString()}</strong>
      </div>
      <div class="summary-cell">
        <span>MISSIONS COMPLETED</span>
        <strong>${player.stats.missionsDone}</strong>
      </div>
      <div class="summary-cell">
        <span>ACTIVE CHARACTER</span>
        <strong>${player.char.name}</strong>
      </div>
      <div class="summary-cell">
        <span>CURRENT DISTRICT</span>
        <strong>${district.name}</strong>
      </div>
      ${extraRows}
    `;
  }

  showStatusModal(title, desc, player) {
    document.getElementById('status-title').textContent = title;
    document.getElementById('status-desc').textContent = desc;
    document.getElementById('status-summary').innerHTML = this._buildSummaryHTML(player);
    document.getElementById('status-modal').classList.remove('hidden');
  }

  hideStatusModal() {
    document.getElementById('status-modal').classList.add('hidden');
  }

  showMissionCompleteModal(mission, payout, player) {
    document.getElementById('mc-title').textContent = mission.title.toUpperCase();
    document.getElementById('mc-subtitle').textContent = `Mission Complete · +$${payout.toLocaleString()} & +${mission.rep} REP`;
    const extra = `
      <div class="summary-cell">
        <span>PAYOUT EARNED</span>
        <strong class="cyan">+$${payout.toLocaleString()}</strong>
      </div>
      <div class="summary-cell">
        <span>REPUTATION</span>
        <strong>${player.reputation} REP (+${mission.rep})</strong>
      </div>
    `;
    document.getElementById('mc-summary').innerHTML = this._buildSummaryHTML(player, extra);
    document.getElementById('mission-complete-modal').classList.remove('hidden');
  }

  hideMissionCompleteModal() {
    document.getElementById('mission-complete-modal').classList.add('hidden');
  }

  updateHUD(dt, state) {
    const { player, weather, wantedStars, wantedCooldown, missions, promptText } = state;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerToast.classList.add('hidden');
    }
    if (this.moneyDeltaTimer > 0) {
      this.moneyDeltaTimer -= dt;
      if (this.moneyDeltaTimer <= 0) this.moneyDeltaEl.classList.remove('show');
    }

    const district = getDistrictAt(player.x, player.y);
    this.districtEl.textContent = district.name;
    this.districtEl.style.color = district.color;
    const clock = weather.getClockString();
    this.envEl.textContent = `${clock} · ${weather.getPeriodLabel()}`;
    this.phoneClock.textContent = clock;

    // Character, money & Empire Score
    this.charAvatar.textContent = player.char.name[0];
    this.charAvatar.className = `char-avatar ${player.activeCharId}`;
    this.charName.textContent = player.char.name.toUpperCase();
    this.charPerk.textContent = player.char.perkLabel;
    this.moneyEl.textContent = Math.floor(player.money).toLocaleString();
    this.empireScoreEl.textContent = player.getEmpireScore().toLocaleString();
    this.repEl.textContent = player.reputation.toLocaleString();

    // Vitals
    const hp = Math.ceil(player.health);
    const arm = Math.ceil(player.armour);
    this.barHealth.style.width = `${hp}%`;
    this.valHealth.textContent = hp;
    this.barArmour.style.width = `${arm}%`;
    this.valArmour.textContent = arm;

    // Vehicle HUD
    if (player.vehicle) {
      this.vehicleHud.classList.remove('hidden');
      this.vehName.textContent = player.vehicle.name.toUpperCase();
      this.vehSpeed.textContent = `${Math.round(player.vehicle.speed * 0.36)} KM/H`;
      this.barNitro.style.width = `${Math.round(player.vehicle.nitro)}%`;
    } else {
      this.vehicleHud.classList.add('hidden');
    }

    // Wanted stars
    const starNodes = this.starsWrap.querySelectorAll('.star');
    starNodes.forEach((el, idx) => {
      el.classList.toggle('active', idx < wantedStars);
    });
    this.starsWrap.classList.toggle('flashing', wantedStars > 0);
    if (wantedStars > 0) {
      this.wantedStateEl.classList.remove('hidden');
      this.wantedStateEl.textContent = wantedCooldown > 2 ? 'EVADING' : 'PURSUIT';
    } else {
      this.wantedStateEl.classList.add('hidden');
    }

    // Objective toast
    if (missions.active && missions.currentStep) {
      const dist = Math.round(
        Math.hypot(player.x - missions.currentStep.target.x, player.y - missions.currentStep.target.y) / 10
      );
      const timerTag = missions.timeLeft !== null ? ` · ⏱ ${Math.ceil(missions.timeLeft)}s` : '';
      this.objWrap.classList.remove('hidden');
      this.objTitle.textContent = `${missions.active.title}${timerTag}`;
      this.objSub.textContent = `${missions.currentStep.label} (${dist}m)`;
    } else if (missions.waypoint) {
      const dist = Math.round(Math.hypot(player.x - missions.waypoint.x, player.y - missions.waypoint.y) / 10);
      this.objWrap.classList.remove('hidden');
      this.objTitle.textContent = 'GPS Waypoint';
      this.objSub.textContent = `Follow cyan guide arrow (${dist}m)`;
    } else {
      this.objWrap.classList.remove('hidden');
      this.objTitle.textContent = 'Free Roam · Solara City';
      this.objSub.textContent = 'Press P for Contracts & Empire, or F at markers';
    }

    // Interaction prompt
    if (promptText) {
      this.interactPrompt.textContent = promptText;
      this.interactPrompt.classList.remove('hidden');
    } else {
      this.interactPrompt.classList.add('hidden');
    }
  }

  renderPhone(state) {
    if (!this.phoneOpen) return;
    const { player, missions, social, weather, quality = 'medium' } = state;
    const district = getDistrictAt(player.x, player.y);
    this.phoneSubhead.textContent = `${player.char.name} · ${district.name}`;

    if (this.phoneTab === 'missions') {
      const cards = MISSION_CATALOG.map((m) => {
        const unlocked = missions.isUnlocked(m, player.reputation);
        const isActive = missions.active && missions.active.id === m.id;
        const isDone = missions.completedIds.has(m.id);
        const estPayout = Math.round(m.basePayout * player.char.payoutMult);

        if (!unlocked) {
          return `
            <div class="phone-card" style="opacity:0.74;border-style:dashed;">
              <div class="phone-card-top">
                <h4>🔒 ${m.title}</h4>
                <span class="tag-badge orange">${m.unlockRep} REP</span>
              </div>
              <p><strong>Storyline Preview · ${m.district}</strong> — ${m.desc}</p>
            </div>
          `;
        }

        return `
          <div class="phone-card">
            <div class="phone-card-top">
              <h4>${m.title}</h4>
              <span class="tag-badge ${isDone ? 'cyan' : ''}">${isDone ? 'CLEARED' : `$${estPayout.toLocaleString()}`}</span>
            </div>
            <p><strong>${m.district}</strong> · ${m.desc} (+${m.rep} REP)</p>
            <button class="phone-btn ${isActive ? 'pink' : ''}" data-start-mission="${m.id}">
              ${isActive ? 'ACTIVE — RESTART WAYPOINT' : 'ACCEPT CONTRACT'}
            </button>
          </div>
        `;
      }).join('');
      this.phoneBody.innerHTML = cards;
    } else if (this.phoneTab === 'map') {
      const distCards = DISTRICTS.map(
        (d) => `
        <div class="phone-card">
          <div class="phone-card-top">
            <h4 style="color:${d.color}">${d.name}</h4>
            <span class="tag-badge cyan">GPS</span>
          </div>
          <p>${d.subtitle}</p>
          <button class="phone-btn" data-waypoint-district="${d.id}">PIN WAYPOINT</button>
        </div>
      `
      ).join('');
      this.phoneBody.innerHTML = `
        <div class="phone-card">
          <div class="phone-card-top">
            <h4>Graphics Quality</h4>
            <span class="tag-badge cyan">${quality.toUpperCase()}</span>
          </div>
          <p>Tune shadow resolution, pixel ratio &amp; rain density for 60 FPS.</p>
          <div class="quality-row">
            <button class="quality-btn ${quality === 'low' ? 'active' : ''}" data-quality="low">LOW</button>
            <button class="quality-btn ${quality === 'medium' ? 'active' : ''}" data-quality="medium">MEDIUM</button>
            <button class="quality-btn ${quality === 'high' ? 'active' : ''}" data-quality="high">HIGH</button>
          </div>
        </div>
        <div class="phone-card">
          <div class="phone-card-top">
            <h4>Live City GPS &amp; Forecast</h4>
            <span class="tag-badge orange">${weather.currentWeather.label}</span>
          </div>
          <p>Tap a district to drop a GPS route, open the full tactical map, or cycle Solara's weather.</p>
          <button class="phone-btn" data-open-fullmap="1">OPEN FULL MAP (M)</button>
          <button class="phone-btn pink" data-cycle-weather="1">CYCLE WEATHER (${weather.currentWeather.label})</button>
        </div>
        ${distCards}
      `;
    } else if (this.phoneTab === 'social') {
      this.phoneBody.innerHTML = social.posts
        .map(
          (p) => `
          <div class="feed-post">
            <div class="feed-head">
              <span class="feed-handle">${p.handle}</span>
              <span class="feed-time">${p.time}</span>
            </div>
            <div class="feed-text">${p.text}</div>
          </div>
        `
        )
        .join('');
    } else if (this.phoneTab === 'crew') {
      const empireScore = player.getEmpireScore();
      const passiveRate = BUSINESSES.reduce(
        (sum, b) => sum + (player.ownedBusinesses.has(b.id) ? b.incomePerTick : 0),
        0
      );
      const bizCards = BUSINESSES.map((b) => {
        const owned = player.ownedBusinesses.has(b.id);
        const canAfford = player.money >= b.cost;
        return `
          <div class="phone-card">
            <div class="phone-card-top">
              <h4>${owned ? '♛ ' : ''}${b.name}</h4>
              <span class="tag-badge ${owned ? 'cyan' : 'orange'}">${owned ? `+$${b.incomePerTick}/12s` : `$${b.cost.toLocaleString()}`}</span>
            </div>
            <p><strong>${b.district}</strong> · ${b.desc}</p>
            ${
              owned
                ? `<button class="phone-btn" data-waypoint-biz="${b.id}">GPS TO PROPERTY</button>`
                : `<button class="phone-btn ${canAfford ? 'pink' : ''}" data-buy-business="${b.id}">${
                    canAfford ? `BUY FOR $${b.cost.toLocaleString()} (+${b.repReward} REP)` : `NEED $${b.cost.toLocaleString()}`
                  }</button>`
            }
          </div>
        `;
      }).join('');

      this.phoneBody.innerHTML = `
        <div class="phone-card">
          <div class="phone-card-top">
            <h4>Empire Score · ${empireScore.toLocaleString()}</h4>
            <span class="tag-badge cyan">${player.reputation} REP</span>
          </div>
          <p>Passive Income: <strong style="color:#38f8a8">+$${passiveRate}/12s</strong> · Escapes: ${player.stats.pursuitsEscaped} · Peak Heat: ${player.stats.maxStars}★</p>
        </div>
        ${bizCards}
        <div class="phone-card">
          <div class="phone-card-top">
            <h4>Ryan &amp; Maya Crew Perks</h4>
            <span class="tag-badge">${player.char.name.toUpperCase()}</span>
          </div>
          <p><strong>Ryan:</strong> +22% vehicle speed &amp; escape handling. <strong>Maya:</strong> +30% heist payouts &amp; -35% heat gain. Press <kbd>Tab</kbd> anytime.</p>
        </div>
      `;
    } else if (this.phoneTab === 'leaderboard') {
      const rows = [
        ...TOP_HUSTLERS.map((h) => ({ ...h, isYou: false })),
        {
          name: `${player.char.name} (You)`,
          tag: 'Solara Rising',
          cash: Math.floor(player.money),
          empireScore: player.getEmpireScore(),
          isYou: true,
        },
      ].sort((a, b) => b.empireScore - a.empireScore);

      this.phoneBody.innerHTML = `
        <div class="phone-card">
          <div class="phone-card-top">
            <h4>Top Hustlers · Empire Rankings</h4>
            <span class="tag-badge orange">SEASON 1</span>
          </div>
          <p>Ranked by unified Empire Score (Cash + Missions + Rep + Wanted Survived).</p>
        </div>
        ${rows
          .map(
            (r, i) => `
          <div class="lb-row ${r.isYou ? 'you' : ''}">
            <div>
              <strong>#${i + 1} ${r.name}</strong>
              <div style="font-size:10px;color:var(--text-dim)">${r.tag} · $${r.cash.toLocaleString()}</div>
            </div>
            <strong style="color:#fbbf24">${r.empireScore.toLocaleString()}</strong>
          </div>
        `
          )
          .join('')}
      `;
    }
  }
}
