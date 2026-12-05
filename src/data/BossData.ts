import type { ObjectiveType } from "../types";
import type { BossType } from "./EnemyData";

export interface BossPhaseConfig {
    hpThreshold: number;      // e.g. 0.66, 0.33
    mechanic: ObjectiveType;
}

export interface BossEncounterConfig {
    id: BossType;
    name: string;
    staggerTime: number;
    phases: BossPhaseConfig[];
}

export const BOSS_REGISTRY: Record<BossType, BossEncounterConfig> = {
    architect: {
        id: "architect",
        name: "THE ARCHITECT",
        staggerTime: 5,
        phases: [
            { hpThreshold: 0.66, mechanic: "orb_dunk" },
            { hpThreshold: 0.33, mechanic: "orb_dunk" },
        ],
    },
    warden: {
        id: "warden",
        name: "THE WARDEN",
        staggerTime: 5,
        phases: [
            { hpThreshold: 0.66, mechanic: "capture" },
            { hpThreshold: 0.33, mechanic: "capture" },
        ],
    },
    singularity: {
        id: "singularity",
        name: "SINGULARITY",
        staggerTime: 5,
        phases: [
            { hpThreshold: 0.66, mechanic: "checkpoints" },
            { hpThreshold: 0.33, mechanic: "checkpoints" },
        ],
    },
    serpent: {
        id: "serpent",
        name: "OUROBOROS",
        staggerTime: 5,
        phases: [
            { hpThreshold: 0.66, mechanic: "checkpoints" },
            { hpThreshold: 0.33, mechanic: "orb_dunk" },
        ],
    },
};
