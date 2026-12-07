import { EnemyChaser } from "./EnemyChaser";
import { EnemyRanger } from "./EnemyRanger";
import { EnemyExploder } from "./EnemyExploder";
import { EnemyShielder } from "./EnemyShielder";
import type { EnemyEntity } from "./EnemyEntity";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import type { EnemyType } from "../../data/EnemyData";
import { EnemySeeker } from "./EnemySeeker";
import { EnemySeekerCage } from "./EnemySeekerCage";
import { EnemySeekerNest } from "./EnemySeekerNest";
import { EnemySnake } from "./EnemySnake";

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
    flanker: EnemyChaser,
    seeker: EnemySeeker,
    seeker_cage: EnemySeekerCage,
    seeker_nest: EnemySeekerNest,
    snake: EnemySnake
};

export const EnemyFactory = {
    create(scene: NeonVectorScene, x: number, y: number, type: EnemyType, wave: number, playerCount: number): EnemyEntity {
        const EntityClass = REGISTRY[type];
        if (!EntityClass) throw new Error(`Enemy type ${type} not found`);
        return new EntityClass(scene, x, y, type, wave, playerCount);
    }
}
