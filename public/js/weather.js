import { WEATHER_STATES } from './config.js';

export class WeatherSystem {
  constructor() {
    // Full 24h cycle (Day -> Evening -> Night -> Dawn) repeats every 12 minutes (720s)
    this.timeOfDay = 11.0; // Start in bright daytime (11:00)
    this.daySpeed = 24 / 720; // 0.03333 hours/sec = 720 seconds per 24h cycle

    this.weatherIndex = 0; // 0: clear, 1: rain, 2: storm
    this.weatherTimer = WEATHER_STATES[0].duration;
    this.rainIntensity = 0;
    this.wetness = 0.28;
    this.windStrength = 0;
    this.windAngle = 0.45;
    this.gustPhase = 0;
    this.lightningAlpha = 0;
    this.nextLightning = 6;

    this.drops = Array.from({ length: 160 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 14 + Math.random() * 18,
      speed: 0.75 + Math.random() * 0.65,
    }));

    this.windStreaks = Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 35 + Math.random() * 55,
      speed: 0.5 + Math.random() * 0.7,
    }));
  }

  get currentWeather() {
    return WEATHER_STATES[this.weatherIndex];
  }

  cycleWeather(forceIndex = null) {
    if (forceIndex !== null) {
      this.weatherIndex = forceIndex % WEATHER_STATES.length;
    } else {
      this.weatherIndex = (this.weatherIndex + 1) % WEATHER_STATES.length;
    }
    this.weatherTimer = this.currentWeather.duration;
    return this.currentWeather;
  }

  update(dt, audio) {
    this.timeOfDay = (this.timeOfDay + dt * this.daySpeed) % 24;
    this.gustPhase += dt * 1.4;

    this.weatherTimer -= dt;
    let changed = null;
    if (this.weatherTimer <= 0) {
      changed = this.cycleWeather();
    }

    const target = this.currentWeather;
    const lerp = Math.min(1, dt * 0.85);
    this.rainIntensity += (target.rainIntensity - this.rainIntensity) * lerp;
    this.wetness += (target.wetness - this.wetness) * lerp;
    this.windStrength += (target.windStrength - this.windStrength) * lerp;
    this.windAngle = 0.45 + Math.sin(this.gustPhase * 0.5) * 0.35;

    // Lightning in tropical storm
    if (this.currentWeather.id === 'storm') {
      this.nextLightning -= dt;
      if (this.nextLightning <= 0) {
        this.lightningAlpha = 0.75;
        this.nextLightning = 5 + Math.random() * 9;
        if (audio) audio.playThunder();
      }
    }
    this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 2.2);

    // Update screen-space rain streaks
    if (this.rainIntensity > 0.03) {
      const driftX = (this.windStrength / 260) * 0.35 + 0.12;
      for (const d of this.drops) {
        d.y += dt * (1.25 + this.rainIntensity * 0.7) * d.speed;
        d.x += dt * driftX * d.speed;
        if (d.y > 1.05) {
          d.y = -0.05;
          d.x = Math.random();
        }
        if (d.x > 1.05) d.x -= 1.1;
      }
    }

    if (this.windStrength > 35) {
      for (const w of this.windStreaks) {
        w.x += dt * (0.45 + this.windStrength / 220) * w.speed;
        w.y += dt * 0.18 * w.speed;
        if (w.x > 1.1) {
          w.x = -0.1;
          w.y = Math.random();
        }
        if (w.y > 1.1) w.y -= 1.2;
      }
    }

    return changed;
  }

  // Returns lateral & longitudinal wind force vector (world px/s^2)
  getWindVector() {
    if (this.windStrength < 10) return { x: 0, y: 0 };
    const gustWave = 0.65 + 0.55 * Math.sin(this.gustPhase * 1.9) + 0.25 * Math.cos(this.gustPhase * 3.7);
    const mag = this.windStrength * Math.max(0.25, gustWave);
    return {
      x: Math.cos(this.windAngle) * mag,
      y: Math.sin(this.windAngle) * mag,
    };
  }

  getGripMultiplier() {
    return this.currentWeather.gripMult;
  }

  // Returns darkness, tint, nightGlow, skyColor, sunColor & sunHeight for smooth Day -> Evening -> Night
  getLighting() {
    const h = this.timeOfDay;
    let darkness = 0;
    let tint = [18, 22, 42];
    let skyColor = '#5d93c9';
    let sunColor = '#fff7e6';

    if (h >= 5 && h < 7.5) {
      // Dawn
      const t = (h - 5) / 2.5;
      darkness = 0.52 * (1 - t) + 0.08 * t;
      tint = [55, 28, 60];
      skyColor = t < 0.5 ? '#59426e' : '#7a6894';
      sunColor = '#ffcaa6';
    } else if (h >= 7.5 && h < 16.5) {
      // Bright Day
      darkness = 0.02;
      tint = [18, 22, 42];
      skyColor = '#5d93c9';
      sunColor = '#fff8ea';
    } else if (h >= 16.5 && h < 20) {
      // Evening / Golden-Hour Sunset
      const t = (h - 16.5) / 3.5;
      darkness = 0.04 + t * 0.44;
      tint = [75, 26, 48];
      skyColor = t < 0.45 ? '#875772' : '#43386b';
      sunColor = t < 0.6 ? '#ff9d5c' : '#c084fc';
    } else {
      // Clear Night (visible & atmospheric, never pitch-black)
      darkness = 0.52;
      tint = [10, 14, 34];
      skyColor = '#1e2c52';
      sunColor = '#bfd6ff';
    }

    // Storm & rain slightly darken daylight
    darkness = Math.min(0.65, darkness + this.rainIntensity * 0.12);

    // Night factor (0..1) used to brighten streetlamps, headlights & neon signage
    const nightGlow = Math.min(1, Math.max(0.18, darkness / 0.52));

    // Smooth sun arc across the sky (-1..1)
    const sunArc = Math.sin(((h - 6) / 24) * Math.PI * 2);

    return { darkness, tint, nightGlow, skyColor, sunColor, sunArc };
  }

  getClockString() {
    const hrs = Math.floor(this.timeOfDay);
    const mins = Math.floor((this.timeOfDay - hrs) * 60);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  getPeriodLabel() {
    const h = this.timeOfDay;
    const weatherTag = this.currentWeather.id !== 'clear' ? ` · ${this.currentWeather.label}` : '';
    if (h >= 5 && h < 7.5) return `DAWN${weatherTag}`;
    if (h >= 7.5 && h < 16.5) return `DAY${weatherTag}`;
    if (h >= 16.5 && h < 20) return `EVENING${weatherTag}`;
    return `NIGHT${weatherTag}`;
  }
}
