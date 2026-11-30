import type { EnemyType } from "../data/EnemyData";

export type BossMechanicType = "destroy_nodes" | "charge_plates" | "orb_dunk";

export interface BossPhaseConfig {
    /** HP percentage that triggers this immune mechanic (e.g. 0.66, 0.33) */
    hpThreshold: number;
    mechanic: BossMechanicType;
}

export interface BossEncounterConfig {
    id: string;
    name: string;
    layoutId: string;              // Forces a bespoke boss arena layout!
    baseHp: number;
    phases: BossPhaseConfig[];
    damagePhaseDuration?: number;  // Optional timed DPS window before shield returns
}
