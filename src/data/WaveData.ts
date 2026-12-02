import type { ObjectiveType } from "../types";

export const WAVE_DEFAULTS = {
    targetEndWave: 30,            // Single knob: scales all enemy unlocks, weights, and threat budgets
    wavesPerRoom: 10,
    chaosWaveInterval: 3,         // Waves 3, 6, 9 are chaos waves

    trickleInterval: 0.65,        // Seconds between individual enemy spawns in normal waves
    chaosTrickleInterval: 0.32,   // Faster trickle during chaos waves
    bossTrickleInterval: 1.8,     // Steady add trickle during boss fights
    interWaveBreak: 1.6,

    // Threat budget scaling (from wave 1 -> targetEndWave)
    baseWaveThreat: 10,
    endWaveThreat: 44,
    baseAliveThreatCap: 10,
    endAliveThreatCap: 26,
    threatPerExtraPlayer: 0.4,    // +40% budget & cap per additional co-op player

    // Boss room add caps (lower than normal waves so boss remains the focal threat)
    bossAliveAddThreatCap: 7,     // Scales with threatPerExtraPlayer
    bossMaxPerRole: 1,            // At most 1 ranger / 1 shielder / 1 tank alive during a boss

    // Early wave advance: starts next wave once 80% of wave threat is defeated
    waveAdvanceClearRatio: 0.2,
    maxWaveStallTime: 14,

    // Escalating objective chance on standard waves
    baseObjectiveChance: 0.15,
    endObjectiveChance: 0.65,
    objectivePool: ["capture", "checkpoints", "orb_dunk"] as ObjectiveType[],
} as const;
