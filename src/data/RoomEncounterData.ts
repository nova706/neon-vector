import type { ChaosWavePreset, RoomEncounterConfig } from "../interfaces/RoomInterfaces";

export const WAVE_ENCOUNTERS: RoomEncounterConfig[] = [
    {
        id: "enc_kinetic_vanguard",
        label: "Kinetic Vanguard",
        waves: 9,
        enemyPool: ["chaser", "flanker", "exploder", "splitter", "tank", "seeker_nest"],
    },
    {
        id: "enc_armored_bastion",
        label: "Armored Bastion",
        waves: 9,
        enemyPool: ["chaser", "ranger", "shielder", "tank"],
    },
    {
        id: "enc_serpents",
        label: "Serpents",
        waves: 9,
        enemyPool: ["chaser", "flanker", "exploder", "snake"],
    },
];

export const BOSS_ENCOUNTERS: RoomEncounterConfig[] = [
    {
        id: "enc_boss_architect",
        label: "The Architect",
        waves: 1,
        enemyPool: ["flanker", "chaser", "splitter", "seeker_nest"],
        bossType: "architect",
    },
    {
        id: "enc_boss_warden",
        label: "The Warden",
        waves: 1,
        enemyPool: ["flanker", "chaser", "exploder"],
        bossType: "warden",
    },
    {
        id: "enc_boss_singularity",
        label: "The Singularity",
        waves: 1,
        enemyPool: ["exploder", "splitter", "chaser"],
        bossType: "singularity",
    },
    {
        id: "enc_boss_serpent",
        label: "Ouroboros",
        waves: 1,
        enemyPool: ["flanker", "splitter", "chaser", "snake"],
        bossType: "serpent",
    },
];

export type ChaosWaveType = "shielded_rangers" | "detonator_rush" | "mitosis_swarm" | "speed_lock" | "serpent_chase";

export const CHAOS_ENCOUNTERS: Record<ChaosWaveType, ChaosWavePreset> = {
    shielded_rangers: {
        label: "AEGIS PHALANX",
        enemies: ["tank", "shielder", "ranger", "tank", "shielder", "ranger"],
        spawnInterval: 0.65,
    },
    detonator_rush: {
        label: "DETONATOR SURGE",
        enemies: ["exploder", "exploder", "flanker", "exploder", "exploder", "flanker", "exploder"],
        spawnInterval: 0.28,
    },
    mitosis_swarm: {
        label: "MITOSIS FLOOD",
        enemies: ["splitter", "splitter", "chaser", "splitter", "splitter", "chaser"],
        spawnInterval: 0.4,
    },
    speed_lock: {
        label: "SPEED LOCK",
        enemies: ["flanker", "flanker", "flanker", "flanker", "seeker_nest", "seeker_nest"],
        spawnInterval: 0.4,
    },
    serpent_chase: {
        label: "SERPENT CHASE",
        enemies: ["flanker", "flanker", "flanker", "snake", "snake", "snake"],
        spawnInterval: 0.4,
    },
};
