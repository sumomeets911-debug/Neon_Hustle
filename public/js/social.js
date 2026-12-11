export const TOP_HUSTLERS = [
  { name: 'Vex_Kuro', tag: 'Ghost of Downtown', cash: 184500, empireScore: 215000 },
  { name: 'Sable_V8', tag: 'Neon Bay Drift Queen', cash: 142900, empireScore: 168400 },
  { name: 'ZeroSignal', tag: 'Central Bank Phantom', cash: 118400, empireScore: 139000 },
  { name: 'HarbourKing', tag: 'Iron Pier Syndicate', cash: 89200, empireScore: 104500 },
  { name: 'DustRunner', tag: 'Valley Outlaw', cash: 61500, empireScore: 73200 },
];

export class SocialFeed {
  constructor() {
    this.posts = [
      {
        handle: '@SolaraPulse',
        time: 'now',
        text: 'Neon Bay boardwalk lights are live tonight. Watch the wet asphalt curves near Club Mirage!',
      },
      {
        handle: '@TrafficWatchSC',
        time: '2m',
        text: 'Solara PD units spotted patrolling Downtown Central Bank and Crown Heights avenues.',
      },
      {
        handle: '@BayMarina',
        time: '5m',
        text: 'Fresh coastal speedboats moored along Neon Bay Piers 1–3. Keys might still be in the ignition.',
      },
    ];
    this.cooldowns = {};
  }

  push(handle, text, key = null, minGapSec = 18) {
    const now = performance.now() * 0.001;
    if (key && this.cooldowns[key] && now - this.cooldowns[key] < minGapSec) {
      return false;
    }
    if (key) this.cooldowns[key] = now;
    this.posts.unshift({ handle, time: 'just now', text });
    if (this.posts.length > 20) this.posts.pop();
    return true;
  }

  onSwitchCharacter(char) {
    if (char.id === 'maya') {
      this.push('@UndergroundSC', 'Word is Maya is taking point tonight — expect cleaner vaults and +30% cuts.', 'char_maya', 22);
    } else {
      this.push('@StreetShift', 'Ryan just stepped behind the wheel. Nobody catches a wheelman in Neon Bay.', 'char_ryan', 22);
    }
  }

  onWantedChanged(stars, districtName) {
    if (stars >= 4) {
      this.push('@SolaraScanner', `ALERT: ${stars}-star pursuit tearing through ${districtName}! Interceptors deployed.`, 'wanted_high', 20);
    } else if (stars >= 2) {
      this.push('@SolaraPD_Tip', `Sirens blaring near ${districtName}. Suspect spotted evading units.`, 'wanted_mid', 22);
    }
  }

  onWeatherChanged(weather) {
    if (weather.id === 'storm') {
      this.push('@SolaraMet', 'TROPICAL STORM WARNING: Hurricane gusts hitting coastal roads & harbour! Expect heavy drift.', 'weather_storm', 25);
    } else if (weather.id === 'rain') {
      this.push('@SolaraMet', 'Heavy rain rolling over Solara City. Wet asphalt turning streets into neon mirrors.', 'weather_rain', 25);
    } else {
      this.push('@SolaraMet', 'Skies clearing over Solara Bay. Crisp visibility across all 5 districts.', 'weather_clear', 25);
    }
  }

  onBoatBoarded() {
    this.push('@MarinaCam', 'Someone just ripped a coastal speedboat off the Neon Bay docks!', 'boat', 28);
  }

  onMissionComplete(mission, payout, charName) {
    this.push(
      '@SolaraLeaks',
      `${charName} just cleared "${mission.title}" in ${mission.district} for $${payout.toLocaleString()}!`,
      null,
      0
    );
  }

  onBusinessPurchased(biz, charName) {
    this.push(
      '@SolaraBiz',
      `${charName} just acquired ${biz.name} in ${biz.district} (+$${biz.incomePerTick}/tick passive revenue).`,
      null,
      0
    );
  }

  onPursuitEscaped(stars, repGain) {
    this.push(
      '@SolaraScanner',
      `Suspect vanished after a ${stars}-star pursuit (+${repGain} REP)! Solara PD lost visual.`,
      'escape',
      15
    );
  }
}
