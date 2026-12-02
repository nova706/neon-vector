import Phaser from "phaser";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { AreaEntity } from "./AreaEntity";
import { type AreaType } from "../../data/AreaData";
import { ABILITY_REGISTRY } from "../../data/AbilityData";

export class AreaMineEntity extends AreaEntity {

    constructor(
        scene: NeonVectorScene,
        x: number,
        y: number,
        kind: AreaType,
        owner: number,
    ) {
        super(scene, x, y, kind, owner);
    }

    override onUpdateEffect(delta: number): void {
        const damage = ABILITY_REGISTRY.mine.damage || 0;
        if (this.scene.getEnemies().some((enemy) => enemy.alive && Phaser.Math.Distance.Between(enemy.x, enemy.y, this.x, this.y) < 70)) {
            this.scene.damageEnemiesNear(this.x, this.y, 120, damage, 300);
            this.scene.effectsManager.addExpandingRing(this.x, this.y, 120, this.areaData.color, 0.42);
            this.remaining = 0;
        }
    }
}
