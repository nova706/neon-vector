import Phaser from "phaser";
import { AREA_REGISTRY } from "../../data/AreaData";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { AreaEntity } from "./AreaEntity";
import type { ObjectiveMechanic } from "../../interfaces/ObjectiveMechanic";
import { GameSignal } from "../../utils/GameSignal";

export class AreaCheckpointEntity extends AreaEntity implements ObjectiveMechanic { // TODO: Does not need to be AreaEntity

    progressChanged = new GameSignal<number>(0);

    constructor(
        scene: NeonVectorScene,
        x: number,
        y: number,
        readonly owner: number,
    ) {
        super(scene, x, y, "checkpoint", owner, AREA_REGISTRY.checkpoint);
    }

    override onUpdateEffect(delta: number): void {
        if (this.progressChanged.value === 1) return;

        const player = this.scene.getPlayers().find((candidate) => candidate.alive
            && Phaser.Math.Distance.Between(candidate.x, candidate.y, this.x, this.y) < this.areaData.radius);
        if (player) {
            this.progressChanged.emit(1);
        }
    }

    override draw(): void {
        const color = this.areaData.color;
        this.graphic.clear();

        if (this.progressChanged.value === 1) {
            this.setAlpha(0.25);
        }

        this.graphic.lineStyle(2, color, 0.8);
        this.graphic.fillStyle(color, 0.04);
        this.graphic.fillCircle(0, 0, this.areaData.radius);
        this.graphic.strokeCircle(0, 0, this.areaData.radius);
    }

    public override destroy(fromScene?: boolean): void {
        this.progressChanged.dispose();
        super.destroy(fromScene);
    }
}
