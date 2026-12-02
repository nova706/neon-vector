import Phaser from "phaser";
import type { AreaType } from "../../data/AreaData";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { AreaEntity } from "./AreaEntity";
import type { PlayerEntity } from "../PlayerEntity";
import type { Attacker } from "../../interfaces/Attacker";
import { GameSignal } from "../../utils/GameSignal";

export class AreaOrbTriggerEntity extends AreaEntity {
    public readonly triggered = new GameSignal<PlayerEntity | null>(null);
    
    private followTarget?: Attacker;
    private customRadius?: number;
    private pulse = 0;
    private hasCarrier = false;

    constructor(
        scene: NeonVectorScene,
        x: number,
        y: number,
        kind: AreaType,
        owner: number,
    ) {
        super(scene, x, y, kind, owner);
    }

    public get effectiveRadius(): number {
        return this.customRadius ?? this.areaData.radius;
    }

    public follow(attacker?: Attacker, customRadius?: number): void {
        this.followTarget = attacker;
        this.customRadius = customRadius;
    }

    protected override onUpdateEffect(delta: number): void {
        this.pulse += delta * 4;

        if (this.followTarget) {
            if (!this.followTarget.alive) {
                this.destroy();
                return;
            }
            this.setPosition(this.followTarget.x, this.followTarget.y);
        }

        const players = this.scene.getPlayers();
        this.hasCarrier = false;
        const reach = this.effectiveRadius;

        for (const p of players) {
            if (!p.alive) continue;

            const carrying = p.stats.hasTag("carrying");
            if (carrying) this.hasCarrier = true;

            if (this.kind === "dunk_zone" && !carrying) continue;

            if (Phaser.Math.Distance.Between(p.x, p.y, this.x, this.y) <= reach + p.radius) {
                this.triggered.emit(p);
                return;
            }
        }
    }

    protected override draw(): void {
        const color = this.areaData.color;
        const r = this.effectiveRadius;
        this.graphic.clear();

        if (this.kind === "orb_pickup") {
            const pulseR = r * (0.85 + Math.sin(this.pulse) * 0.12);
            this.graphic.lineStyle(2, color, 0.85);
            this.graphic.strokeCircle(0, 0, pulseR);
            this.graphic.fillStyle(color, 0.75);
            this.graphic.fillCircle(0, 0, 8);
        } else {
            this.graphic.lineStyle(this.hasCarrier ? 3.5 : 2, color, this.hasCarrier ? 1 : 0.45);
            this.graphic.fillStyle(color, this.hasCarrier ? 0.14 : 0.04);
            this.graphic.fillCircle(0, 0, r);
            this.graphic.strokeCircle(0, 0, r);
        }
    }

    public override destroy(fromScene?: boolean): void {
        this.triggered.dispose();
        super.destroy(fromScene);
    }
}
