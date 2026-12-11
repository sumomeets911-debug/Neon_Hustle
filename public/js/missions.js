export const MISSION_CATALOG = [
  {
    id: 'midnight_rush',
    title: 'Midnight Rush',
    district: 'Iron Harbour → Neon Bay',
    unlockRep: 0,
    basePayout: 1800,
    rep: 120,
    timeLimit: 95,
    setTime: 3.35, // 03:21 AM pre-dawn rush
    start: { x: 3680, y: 2020 },
    desc: 'High-speed delivery from Iron Harbour to Neon Bay before sunrise.',
    steps: [
      { label: 'Grab courier cargo at Iron Harbour Logistics', type: 'reach', target: { x: 3680, y: 2020 }, radius: 85 },
      { label: 'Deliver cargo to Neon Bay Club Mirage before sunrise', type: 'reach', target: { x: 670, y: 2725 }, radius: 105, heatOnStart: 1 },
    ],
  },
  {
    id: 'neon_nights',
    title: 'Neon Nights',
    district: 'Neon Bay',
    unlockRep: 0,
    basePayout: 1650,
    rep: 110,
    timeLimit: 110,
    start: { x: 1020, y: 2760 },
    desc: 'Underground street race through Neon Bay glowing checkpoints.',
    steps: [
      { label: 'Drive through Checkpoint 1: Palms Hotel Strip', type: 'reach_vehicle', target: { x: 1540, y: 2820 }, radius: 95 },
      { label: 'Hit Checkpoint 2: Bayside Avenue Turn', type: 'reach_vehicle', target: { x: 2060, y: 2480 }, radius: 95 },
      { label: 'Clear Checkpoint 3: Pulse Nightclub Chicane', type: 'reach_vehicle', target: { x: 1540, y: 1980 }, radius: 95 },
      { label: 'Cross Finish Line outside Club Mirage', type: 'reach_vehicle', target: { x: 670, y: 2820 }, radius: 105 },
    ],
  },
  {
    id: 'storm_chaser',
    title: 'Storm Chaser',
    district: 'Downtown Solara',
    unlockRep: 0,
    basePayout: 2400,
    rep: 145,
    forceWeather: 2, // Hurricane Gusts
    start: { x: 2060, y: 1980 },
    desc: 'Navigate flooded Downtown Solara streets during a hurricane to recover a cargo crate.',
    steps: [
      { label: 'Recover storm-dropped Cargo Crate near Nexus Tower', type: 'reach', target: { x: 2580, y: 2295 }, radius: 85 },
      { label: 'Haul the crate to Iron Harbour Warehouse 4', type: 'reach', target: { x: 4420, y: 1840 }, radius: 105, heatOnStart: 1 },
    ],
  },
  {
    id: 'million_dollar_job',
    title: 'The Million Dollar Job',
    district: 'Downtown → Ocean Escape',
    unlockRep: 0,
    basePayout: 25000, // Your personal clean cut from the $1M vault score
    rep: 260,
    start: { x: 2280, y: 1840 },
    desc: 'Multi-stage Downtown Solara bank heist with police pursuit and coastal speedboat "Ocean Escape" getaway.',
    steps: [
      { label: 'Breach Solara Central Bank Vault', type: 'reach', target: { x: 2280, y: 1840 }, radius: 85 },
      { label: 'Fight through police pursuit to Neon Bay Pier 2', type: 'reach', target: { x: 1495, y: 3000 }, radius: 105, heatOnStart: 3 },
      { label: 'Board a Coastal Speedboat at the Pier', type: 'in_boat', target: { x: 1555, y: 3190 }, radius: 260 },
      { label: 'Ocean Escape: Reach the offshore extraction buoy', type: 'reach', target: { x: 480, y: 3420 }, radius: 135 },
    ],
  },
  // Upcoming storyline missions (unlock as Reputation grows)
  {
    id: 'double_cross',
    title: 'Double Cross',
    district: 'Crown Heights',
    unlockRep: 350,
    basePayout: 14000,
    rep: 220,
    start: { x: 1245, y: 675 },
    desc: 'Ambush a crooked broker at Crown Estate and vanish before his security locks down the avenue.',
    steps: [
      { label: 'Infiltrate Crown Estate courtyard', type: 'reach', target: { x: 1245, y: 675 }, radius: 85 },
      { label: 'Deliver the ledger to Dust Valley Rusted Saloon', type: 'reach', target: { x: 3860, y: 660 }, radius: 105, heatOnStart: 2 },
    ],
  },
  {
    id: 'blackout',
    title: 'Blackout',
    district: 'Dust Valley → Downtown',
    unlockRep: 650,
    basePayout: 22000,
    rep: 310,
    forceWeather: 1,
    start: { x: 3860, y: 660 },
    desc: 'Sabotage the grid relay outside Dust Valley and hit the darkened Downtown Apex Exchange.',
    steps: [
      { label: 'Grab EMP unit at Dust Garage', type: 'reach', target: { x: 3875, y: 1185 }, radius: 85 },
      { label: 'Deploy EMP at Downtown Apex Exchange', type: 'reach', target: { x: 2825, y: 2295 }, radius: 95, heatOnStart: 3 },
      { label: 'Escape to Iron Harbour Pier', type: 'reach', target: { x: 3610, y: 2980 }, radius: 105 },
    ],
  },
  {
    id: 'king_of_solara',
    title: 'King of Solara',
    district: 'All Districts',
    unlockRep: 1000,
    basePayout: 50000,
    rep: 500,
    start: { x: 2270, y: 2300 },
    desc: 'Seize control of the city syndicate from Nexus Tower and survive a full-city lockdown.',
    steps: [
      { label: 'Claim syndicate keys at Nexus Tower', type: 'reach', target: { x: 2270, y: 2300 }, radius: 90 },
      { label: 'Survive 4-star pursuit & rally at Villa Solara', type: 'reach', target: { x: 680, y: 690 }, radius: 105, heatOnStart: 4 },
    ],
  },
];

export class MissionManager {
  constructor() {
    this.active = null;
    this.stepIndex = 0;
    this.timeLeft = null;
    this.completedIds = new Set();
    this.waypoint = null;
  }

  get currentStep() {
    if (!this.active) return null;
    return this.active.steps[this.stepIndex] || null;
  }

  get targetPos() {
    if (this.currentStep) return this.currentStep.target;
    return this.waypoint;
  }

  isUnlocked(mission, playerRep) {
    return playerRep >= (mission.unlockRep || 0);
  }

  startMission(missionId, playerRep, callbacks = {}) {
    const mission = MISSION_CATALOG.find((m) => m.id === missionId);
    if (!mission) return { ok: false, reason: 'not_found' };
    if (!this.isUnlocked(mission, playerRep)) {
      return { ok: false, reason: 'locked', requiredRep: mission.unlockRep };
    }
    this.active = mission;
    this.stepIndex = 0;
    this.timeLeft = mission.timeLimit || null;

    if (typeof mission.setTime === 'number' && callbacks.onSetTime) {
      callbacks.onSetTime(mission.setTime);
    }
    if (typeof mission.forceWeather === 'number' && callbacks.onForceWeather) {
      callbacks.onForceWeather(mission.forceWeather);
    }
    const step = this.currentStep;
    if (step && step.heatOnStart && callbacks.onSetHeat) {
      callbacks.onSetHeat(step.heatOnStart);
    }
    return { ok: true, mission };
  }

  cancelMission() {
    this.active = null;
    this.stepIndex = 0;
    this.timeLeft = null;
  }

  update(dt, player, addHeatFn, onComplete, onFail) {
    if (!this.active) return;

    if (this.timeLeft !== null) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        const failed = this.active;
        this.cancelMission();
        if (onFail) onFail(failed, 'Sunrise arrived before delivery!');
        return;
      }
    }

    const step = this.currentStep;
    if (!step) return;

    const dist = Math.hypot(player.x - step.target.x, player.y - step.target.y);
    let satisfied = false;

    if (step.type === 'reach') {
      satisfied = dist <= step.radius;
    } else if (step.type === 'reach_vehicle') {
      satisfied = dist <= step.radius && !!player.vehicle;
    } else if (step.type === 'in_vehicle') {
      satisfied = !!player.vehicle && player.vehicle.category !== 'boat';
    } else if (step.type === 'in_boat') {
      satisfied = !!player.vehicle && player.vehicle.category === 'boat';
    }

    if (satisfied) {
      this.stepIndex += 1;
      if (this.stepIndex >= this.active.steps.length) {
        const finished = this.active;
        this.completedIds.add(finished.id);
        this.active = null;
        this.stepIndex = 0;
        this.timeLeft = null;
        onComplete(finished);
      } else {
        const nextStep = this.currentStep;
        if (nextStep && nextStep.heatOnStart && addHeatFn) {
          addHeatFn(nextStep.heatOnStart);
        }
      }
    }
  }
}
