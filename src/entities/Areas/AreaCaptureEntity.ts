import Phaser from "phaser";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { AreaEntity } from "./AreaEntity";
import { AREA_REGISTRY } from "../../data/AreaData";
import type { ObjectiveMechanic } from "../../interfaces/ObjectiveMechanic";
import { GameSignal } from "../../utils/GameSignal";

export class AreaCaptureEntity extends AreaEntity implements ObjectiveMechanic {

    progressChanged = new GameSignal<number>(0);

    constructor(
        scene: NeonVectorScene,
        x: number,
        y: number,
        readonly owner: number,
    ) {
        super(scene, x, y, "capture", owner, AREA_REGISTRY.capture);
    }

    override onUpdateEffect(delta: number): void {
        if (this.progressChanged.value === 1) return;

        if (this.scene.getPlayers().some((player) => player.alive && Phaser.Math.Distance.Between(player.x, player.y, this.x, this.y) < this.areaData.radius)) {
            const progress = this.progressChanged.value;
            this.progressChanged.emit(Math.min(1, progress + delta / 8))
        }
    }

    override draw(): void {
        const color = this.areaData.color;
        this.graphic.clear();

        this.graphic.lineStyle(2, color, 0.8);
        this.graphic.fillStyle(color, 0.04);
        this.graphic.fillCircle(0, 0, this.areaData.radius);
        this.graphic.strokeCircle(0, 0, this.areaData.radius);

        this.graphic.lineStyle(4, color, 0.95);
        this.graphic.beginPath();
        this.graphic.arc(0, 0, this.areaData.radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.progressChanged.value);
        this.graphic.strokePath();
    }

    public override destroy(fromScene?: boolean): void {
        this.progressChanged.dispose();
        super.destroy(fromScene);
    }
}
