import { EnemyChaser } from "./EnemyChaser";
import { EnemyRanger } from "./EnemyRanger";
import { EnemyExploder } from "./EnemyExploder";
import { EnemyShielder } from "./EnemyShielder";
import type { EnemyEntity } from "./EnemyEntity";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import type { EnemyType } from "../../data/EnemyData";

type Constructor = new (
    scene: NeonVectorScene,
    x: number,
    y: number,
    type: EnemyType,
    wave: number,
    playerCount: number) => EnemyEntity

const REGISTRY: Record<EnemyType, Constructor> = {
    ranger: EnemyRanger,
    exploder: EnemyExploder,
    shielder: EnemyShielder,
    chaser: EnemyChaser,
    splitter: EnemyChaser,
    tank: EnemyChaser,
    flanker: EnemyChaser
};

export const EnemyFactory = {
    create(scene: NeonVectorScene, x: number, y: number, type: EnemyType, wave: number, playerCount: number): EnemyEntity {
        const EntityClass = REGISTRY[type];
        if (!EntityClass) throw new Error(`Enemy type ${type} not found`);
        return new EntityClass(scene, x, y, type, wave, playerCount);
    }
}
