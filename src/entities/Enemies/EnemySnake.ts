import Phaser from "phaser";
import type { EnemyAttack, EnemyType } from "../../data/EnemyData";
import { EnemyEntity } from "./EnemyEntity";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";

interface BodySegment {
    x: number;
    y: number;
    radius: number;
}

export class EnemySnake extends EnemyEntity {
    private static readonly FIXED_DT = 1 / 60;

    private readonly segments: BodySegment[] = [];
    private readonly segmentCount = 8;
    private readonly segmentSpacing = 12;

    private moveAngle = Math.random() * Math.PI * 2;
    private slitherTime = Math.random() * 10;
    private orbitDirection = Phaser.Math.RND.sign();
    private directionFlipTimer = Phaser.Math.FloatBetween(2.5, 5.0);

    private readonly acidPoolAttack: EnemyAttack;

    constructor(scene: NeonVectorScene, x: number, y: number, type: EnemyType, wave: number, playerCount: number) {
        super(scene, x, y, type, wave, playerCount);

        this.acidPoolAttack = this.getAttackByKey("acidPool");

        for (let i = 0; i < this.segmentCount; i++) {
            const t = i / (this.segmentCount - 1);
            const radius = Phaser.Math.Linear(this.radius * 0.82, 5, t);
            this.segments.push({
                x: x - (i + 1) * this.segmentSpacing,
                y,
                radius,
            });
        }
    }

    public override update(delta: number): void {
        if (!this.alive) return;

        this.slitherTime += delta;
        this.directionFlipTimer -= delta;
        if (this.directionFlipTimer <= 0) {
            this.orbitDirection *= -1;
            this.directionFlipTimer = Phaser.Math.FloatBetween(2.5, 5.5);
        }

        super.update(delta);

        this.updateSegments();
    }

    protected override updateMovement(): void {
        const target = this.currentTarget;
        if (!target) {
            this.body.setVelocity(0, 0);
            return;
        }

        const speed = this.stats.getStat("moveSpeed");
        const preferredDist = this.acidPoolAttack.range;
        const dist = Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y);

        // Tangent angle around the player + radial pull toward preferred standoff distance
        const angleToTarget = Phaser.Math.Angle.Between(this.x, this.y, target.x, target.y);
        const radialBias = Phaser.Math.Clamp((dist - preferredDist) / 140, -0.85, 0.85);
        const desiredAngle = angleToTarget + this.orbitDirection * (Math.PI * 0.5 - radialBias);

        // Steer smoothly with a slither weave
        const diff = Phaser.Math.Angle.Wrap(desiredAngle - this.moveAngle);
        const turnRate = 2.6;
        this.moveAngle += Phaser.Math.Clamp(diff, -turnRate * EnemySnake.FIXED_DT, turnRate * EnemySnake.FIXED_DT);

        const weave = Math.sin(this.slitherTime * 6.0) * 0.45;
        const heading = this.moveAngle + weave;

        this.applyWallSlide(Math.cos(heading), Math.sin(heading), speed);
    }

    protected override updateBehavior(_delta: number): void {
        if (this.attackCooldown > 0) return;

        const target = this.currentTarget;
        if (!target) return;

        const distance = Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y);
        if (distance > this.acidPoolAttack.range + 110) return;

        this.resetAttackCooldown(this.acidPoolAttack);
        const tail = this.segments[this.segments.length - 1];
        this.scene.spawnAreaAt("acid_pool", -1, tail.x, tail.y);
    }

    private updateSegments(): void {
        let leaderX = this.x;
        let leaderY = this.y;

        for (const seg of this.segments) {
            const dx = leaderX - seg.x;
            const dy = leaderY - seg.y;
            const dist = Math.hypot(dx, dy);

            if (dist > this.segmentSpacing) {
                const angle = Math.atan2(dy, dx);
                seg.x = leaderX - Math.cos(angle) * this.segmentSpacing;
                seg.y = leaderY - Math.sin(angle) * this.segmentSpacing;
            }
            leaderX = seg.x;
            leaderY = seg.y;
        }
    }

    protected override draw(): void {
        const g = this.graphic;
        g.clear();

        const strokeAlpha = 0.9;

        // 1. Draw trailing segments from tail tip -> neck as directional triangles
        for (let i = this.segments.length - 1; i >= 0; i--) {
            const seg = this.segments[i];
            const leader = i === 0 ? { x: this.x, y: this.y } : this.segments[i - 1];
            const segAngle = Math.atan2(leader.y - seg.y, leader.x - seg.x);

            const ox = seg.x - this.x;
            const oy = seg.y - this.y;

            this.drawDirectionalTriangle(g, ox, oy, seg.radius * 1.25, segAngle, this.color, strokeAlpha);
        }

        // 2. Draw eye-less angular viper head
        g.lineStyle(1.5, this.color, strokeAlpha);
        this.drawArrowheadHead(g, this.radius * 1.35, this.moveAngle, true);

        // Inner geometric core plate
        g.lineStyle(1, 0xffffff, 0.85);
        this.drawArrowheadHead(g, this.radius * 0.72, this.moveAngle, false);

        if (this.stats.hasTag("carrying")) {
            g.lineStyle(2.5, 0xb967ff, 0.95);
            g.strokeCircle(0, 0, this.radius + 7);
            g.fillStyle(0xb967ff, 0.35);
            g.fillCircle(0, -this.radius - 8, 5);
        }
    }

    private drawDirectionalTriangle(
        g: Phaser.GameObjects.Graphics,
        cx: number,
        cy: number,
        size: number,
        angle: number,
        color: number,
        alpha: number
    ): void {
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);

        const localPts = [
            { x: size * 1.15, y: 0 },
            { x: -size * 0.85, y: -size * 0.82 },
            { x: -size * 0.45, y: 0 },
            { x: -size * 0.85, y: size * 0.82 },
        ];

        const worldPts = localPts.map((p) => ({
            x: cx + p.x * cos - p.y * sin,
            y: cy + p.x * sin + p.y * cos,
        }));

        g.fillStyle(0x0b0e17, 0.92);
        g.beginPath();
        g.moveTo(worldPts[0].x, worldPts[0].y);
        for (let i = 1; i < worldPts.length; i++) g.lineTo(worldPts[i].x, worldPts[i].y);
        g.closePath();
        g.fillPath();

        g.lineStyle(1, color, alpha);
        g.strokePath();
    }

    private drawArrowheadHead(
        g: Phaser.GameObjects.Graphics,
        size: number,
        angle: number,
        fill: boolean
    ): void {
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);

        const localPts = [
            { x: size * 1.25, y: 0 },
            { x: -size * 0.25, y: -size * 0.85 },
            { x: -size * 0.95, y: 0 },
            { x: -size * 0.25, y: size * 0.85 },
        ];

        const worldPts = localPts.map((p) => ({
            x: p.x * cos - p.y * sin,
            y: p.x * sin + p.y * cos,
        }));

        g.beginPath();
        g.moveTo(worldPts[0].x, worldPts[0].y);
        for (let i = 1; i < worldPts.length; i++) g.lineTo(worldPts[i].x, worldPts[i].y);
        g.closePath();

        if (fill) {
            g.fillStyle(0x0b0e17, 0.95);
            g.fillPath();
        }
        g.strokePath();
    }
}
