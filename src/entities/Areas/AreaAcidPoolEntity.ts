import Phaser from "phaser";
import type { AreaType } from "../../data/AreaData";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { AreaEntity } from "./AreaEntity";

export class AreaAcidPoolEntity extends AreaEntity {
    private tickTimer = 0.2;
    private readonly tickInterval = 0.45;
    private readonly damagePerTick = 12;
    private pulse = Math.random() * Math.PI * 2;

    constructor(
        scene: NeonVectorScene,
        x: number,
        y: number,
        kind: AreaType,
        owner: number
    ) {
        super(scene, x, y, kind, owner);
    }

    protected override onUpdateEffect(delta: number): void {
        this.pulse += delta * 5;
        this.tickTimer -= delta;
        if (this.tickTimer > 0) return;

        this.tickTimer = this.tickInterval;
        const r = this.areaData.radius;

        for (const p of this.scene.getPlayers()) {
            if (!p.alive) continue;
            if (Phaser.Math.Distance.Between(p.x, p.y, this.x, this.y) <= r + p.radius) {
                p.takeDamage(this.damagePerTick);
            }
        }
    }

    protected override draw(): void {
        const color = this.areaData.color;
        const r = this.areaData.radius;
        const fade = Phaser.Math.Clamp(this.remaining / 1.2, 0.15, 1);

        this.graphic.clear();
        this.graphic.fillStyle(color, 0.16 * fade);
        this.graphic.fillCircle(0, 0, r);

        this.graphic.lineStyle(2, color, 0.75 * fade);
        this.graphic.strokeCircle(0, 0, r);

        // Bubbling inner ring
        const innerR = r * (0.45 + Math.sin(this.pulse) * 0.12);
        this.graphic.lineStyle(1.5, color, 0.45 * fade);
        this.graphic.strokeCircle(0, 0, innerR);
    }
}
