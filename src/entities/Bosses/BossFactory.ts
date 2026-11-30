import type { BossType } from "../../data/EnemyData";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { BossArchitect } from "./BossArchitect";
import type { BossBase } from "./BossBase";
import { BossSingularity } from "./BossSingularity";
import { BossWarden } from "./BossWarden";

type Constructor = new (
    scene: NeonVectorScene,
    x: number,
    y: number,
    wave: number,
    playerCount: number) => BossBase

const REGISTRY: Record<BossType, Constructor> = {
    architect: BossArchitect,
    singularity: BossSingularity,
    warden: BossWarden
};

export const BossFactory = {
    create(scene: NeonVectorScene, x: number, y: number, type: BossType, wave: number, playerCount: number): BossBase {
        const BossClass = REGISTRY[type];
        if (!BossClass) throw new Error(`Boss type ${type} not found`);
        return new BossClass(scene, x, y, wave, playerCount);
    }
}
