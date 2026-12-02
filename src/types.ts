import type { AbilityType } from "./data/AbilityData";
import type { WeaponType } from "./data/WeaponData";
import type { SuperType } from "./data/SuperData";
import type { EnemyEntity } from "./entities/Enemies/EnemyEntity";

export type ObjectiveType = "capture" | "checkpoints" | "orb_dunk";
export const objectiveTypes: ObjectiveType[] = ["capture", "checkpoints", "orb_dunk"]

export interface WeaponHitResult {
    enemy: EnemyEntity;
    isPrecision: boolean;
}

export interface PlayerLoadout {
    weapon: WeaponType;
    super: SuperType;
    minor: AbilityType;
}

export interface PlayerData {
    index: number;
    color: number;
    loadout: PlayerLoadout;
}

export interface PlayerCommand {
    moveX: number;
    moveY: number;
    aimX: number;
    aimY: number;
    fire: boolean;
    useMinor: boolean;
    useSuper: boolean;
}

export interface GameData {
    players: PlayerLoadout[];
}
