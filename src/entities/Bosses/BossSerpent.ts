import Phaser from "phaser";
import { BOSS_REGISTRY } from "../../data/BossData";
import type { EnemyAttack } from "../../data/EnemyData";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { BossBase } from "./BossBase";
import { PhysicsCast } from "../../utils/PhysicsCast";

interface SerpentSegment {
    x: number;
    y: number;
    radius: number;
}

type SerpentAttackState = "idle" | "spit_telegraph" | "lunge_telegraph" | "lunge_dash" | "coil";

export class BossSerpent extends BossBase {
    private static readonly FIXED_DT = 1 / 60;

    private readonly segments: SerpentSegment[] = [];
    private readonly segmentCount = 14;
    private readonly segmentSpacing = 22;

    private moveAngle = 0;
    private slitherTime = 0;

    private attackState: SerpentAttackState = "idle";
    private attackTimer = 0;
    private lungeAngle = 0;
    private acidDropTimer = 0;
    private segmentTouchCooldown = 0;
    private lungeHitPlayers = new Set<string>();

    private readonly spitAttack: EnemyAttack;
    private readonly lungeAttack: EnemyAttack;
    private readonly coilAttack: EnemyAttack;

    protected override get shouldTrackTarget(): boolean {
        return this.attackState === "idle";
    }

    constructor(scene: NeonVectorScene, x: number, y: number, wave: number, playerCount: number) {
        super(scene, x, y, BOSS_REGISTRY.serpent, wave, playerCount);

        this.spitAttack = this.getAttackByKey("spit");
        this.lungeAttack = this.getAttackByKey("lunge");
        this.coilAttack = this.getAttackByKey("coil");

        for (let i = 0; i < this.segmentCount; i++) {
            const t = i / (this.segmentCount - 1);
            const radius = Phaser.Math.Linear(this.radius * 0.82, 8, t);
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
        this.segmentTouchCooldown = Math.max(0, this.segmentTouchCooldown - delta);

        super.update(delta);

        this.updateSegments();
        this.updateSegmentContactDamage();
    }

    protected override updateBehavior(delta: number): void {
        if (this.attackState === "idle") {
            const target = this.currentTarget;
            if (!target || this.attackCooldown > 0) return;

            this.pickNextAttack(target.x, target.y);
            return;
        }

        this.attackTimer -= delta;
        this.telegraphGraphics.clear();

        if (this.attackState === "spit_telegraph") {
            this.updateSpitTelegraph();
        } else if (this.attackState === "lunge_telegraph") {
            this.updateLungeTelegraph();
        } else if (this.attackState === "lunge_dash") {
            this.updateLungeDash(delta);
        } else if (this.attackState === "coil") {
            this.updateCoil(delta);
        }
    }

    protected override updateMovement(): void {
        if (this.attackState === "lunge_telegraph") {
            this.body.setVelocity(0, 0);
            return;
        }

        if (this.attackState === "lunge_dash") {
            const dashDuration = Math.max(0.1, this.lungeAttack.duration!);
            const dashSpeed = this.lungeAttack.range / dashDuration;
            this.body.setMaxVelocity(dashSpeed + 100, dashSpeed + 100);
            this.body.setVelocity(
                Math.cos(this.lungeAngle) * dashSpeed,
                Math.sin(this.lungeAngle) * dashSpeed
            );
            return;
        }

        // Reset maxVelocity whenever not lunging
        this.body.setMaxVelocity(this.maxSpeed, this.maxSpeed);

        const target = this.currentTarget;
        if (!target) {
            this.body.setVelocity(0, 0);
            return;
        }

        const baseSpeed = this.stats.getStat("moveSpeed");

        if (this.attackState === "coil") {
            const toPlayer = Phaser.Math.Angle.Between(this.x, this.y, target.x, target.y);
            const orbitAngle = toPlayer + Math.PI * 0.42;
            const orbitX = this.x + Math.cos(orbitAngle) * 120;
            const orbitY = this.y + Math.sin(orbitAngle) * 120;
            this.steerToward(orbitX, orbitY, 4.2, baseSpeed * 1.45, false);
            return;
        }

        const speedMult = this.attackState === "spit_telegraph" ? 0.4 : 1.0;
        this.steerToward(target.x, target.y, 2.1, baseSpeed * speedMult, this.attackState === "idle");
    }

    private pickNextAttack(targetX: number, targetY: number): void {
        const dist = Phaser.Math.Distance.Between(this.x, this.y, targetX, targetY);
        const roll = Math.random();

        if (dist <= this.lungeAttack.range && dist > 220 && roll < 0.4) {
            this.attackState = "lunge_telegraph";
            this.attackTimer = this.lungeAttack.chargeTime!;
            this.lungeAngle = Phaser.Math.Angle.Between(this.x, this.y, targetX, targetY);
        } else if (dist <= this.spitAttack.range && roll < 0.75) {
            this.attackState = "spit_telegraph";
            this.attackTimer = this.spitAttack.chargeTime!;
            this.lungeAngle = Phaser.Math.Angle.Between(this.x, this.y, targetX, targetY);
        } else {
            this.attackState = "coil";
            this.attackTimer = this.coilAttack.duration!;
            this.acidDropTimer = 0.15;
        }
    }

    private updateSpitTelegraph(): void {
        const lockWindow = 0.22; // Final 0.22s locks aim so players can dodge
        const isLocked = this.attackTimer <= lockWindow;

        if (!isLocked && this.currentTarget) {
            const desired = Phaser.Math.Angle.Between(this.x, this.y, this.currentTarget.x, this.currentTarget.y);
            const diff = Phaser.Math.Angle.Wrap(desired - this.lungeAngle);
            // Smooth angular tracking rather than instant snap
            this.lungeAngle += Phaser.Math.Clamp(diff, -0.04, 0.04);
            this.moveAngle = this.lungeAngle;
        }

        // Telegraph lines brighten and thicken once locked
        this.telegraphGraphics.lineStyle(isLocked ? 3.5 : 2, isLocked ? 0xffffff : this.color, isLocked ? 0.85 : 0.45);
        for (const offset of [-0.26, 0, 0.26]) {
            const a = this.lungeAngle + offset;
            this.telegraphGraphics.lineBetween(
                this.x,
                this.y,
                this.x + Math.cos(a) * this.spitAttack.range,
                this.y + Math.sin(a) * this.spitAttack.range
            );
        }

        if (this.attackTimer <= 0) {
            const finalDamage = Math.round(this.spitAttack.damage * this.stats.getStat("damageMultiplier"));
            const wallGroup = this.scene.mapController.wallGroup;
            const players = this.scene.getPlayers();
            const boltSpeed = 750;

            for (const offset of [-0.26, 0, 0.26]) {
                const a = this.lungeAngle + offset;
                const dirX = Math.cos(a);
                const dirY = Math.sin(a);
                const startX = this.x + dirX * (this.radius + 8);
                const startY = this.y + dirY * (this.radius + 8);

                const cast = PhysicsCast.raycast({
                    x: startX,
                    y: startY,
                    angle: a,
                    range: this.spitAttack.range,
                    radius: 6,
                    targets: players,
                    blockers: wallGroup,
                });

                const travelDist = Phaser.Math.Distance.Between(startX, startY, cast.endX, cast.endY);
                const lifetime = Math.max(0.08, travelDist / boltSpeed);

                this.scene.effectsManager.addProjectile(
                    startX,
                    startY,
                    dirX,
                    dirY,
                    travelDist,
                    this.color,
                    lifetime
                );

                for (const hit of cast.hits) {
                    hit.target.takeDamage(finalDamage, this, this.spitAttack.knockback);
                }
            }

            this.finishAttack(this.spitAttack);
        }
    }

    private updateLungeTelegraph(): void {
        this.moveAngle = this.lungeAngle;
        this.telegraphGraphics.lineStyle(4, 0xff2a6d, 0.55);
        this.telegraphGraphics.lineBetween(
            this.x,
            this.y,
            this.x + Math.cos(this.lungeAngle) * this.lungeAttack.range,
            this.y + Math.sin(this.lungeAngle) * this.lungeAttack.range
        );

        if (this.attackTimer <= 0) {
            this.attackState = "lunge_dash";
            this.attackTimer = this.lungeAttack.duration!;
            this.acidDropTimer = 0.08;
            this.lungeHitPlayers.clear();
        }
    }

    // Inside updateLungeDash(delta):
    private updateLungeDash(delta: number): void {
        this.acidDropTimer -= delta;
        if (this.acidDropTimer <= 0) {
            this.acidDropTimer = 0.11;
            const tail = this.segments[this.segments.length - 1];
            this.scene.spawnAreaAt("acid_pool", -1, tail.x, tail.y);
        }

        // Forward bite hitbox centered slightly ahead of the snout
        const biteX = this.x + Math.cos(this.lungeAngle) * (this.radius * 0.5);
        const biteY = this.y + Math.sin(this.lungeAngle) * (this.radius * 0.5);
        const biteRadius = this.radius + 16;
        const finalDamage = Math.round(this.lungeAttack.damage * this.stats.getStat("damageMultiplier"));

        for (const p of this.scene.getPlayers()) {
            if (!p.alive || this.lungeHitPlayers.has(p.id)) continue;
            if (Phaser.Math.Distance.Between(biteX, biteY, p.x, p.y) <= biteRadius + p.radius) {
                this.lungeHitPlayers.add(p.id);
                p.takeDamage(finalDamage, this, this.lungeAttack.knockback);
            }
        }

        if (this.attackTimer <= 0) {
            this.body.setMaxVelocity(this.maxSpeed, this.maxSpeed);
            this.finishAttack(this.lungeAttack);
        }
    }

    private updateCoil(delta: number): void {
        this.acidDropTimer -= delta;
        if (this.acidDropTimer <= 0) {
            this.acidDropTimer = 0.45;
            const midSeg = this.segments[Math.floor(this.segments.length * 0.6)];
            this.scene.spawnAreaAt("acid_pool", -1, midSeg.x, midSeg.y);
        }

        if (this.attackTimer <= 0) {
            this.finishAttack(this.coilAttack);
        }
    }

    private finishAttack(attack: EnemyAttack): void {
        this.telegraphGraphics.clear();
        this.attackState = "idle";
        this.resetAttackCooldown(attack);
    }

    private steerToward(
        tx: number,
        ty: number,
        turnRate: number,
        speed: number,
        withSlither: boolean
    ): void {
        const desired = Phaser.Math.Angle.Between(this.x, this.y, tx, ty);
        const diff = Phaser.Math.Angle.Wrap(desired - this.moveAngle);
        this.moveAngle += Phaser.Math.Clamp(diff, -turnRate * BossSerpent.FIXED_DT, turnRate * BossSerpent.FIXED_DT);

        const weave = withSlither ? Math.sin(this.slitherTime * 5.5) * 0.35 : 0;
        const heading = this.moveAngle + weave;

        this.applyWallSlide(Math.cos(heading), Math.sin(heading), speed);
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

    private updateSegmentContactDamage(): void {
        if (this.meleeCooldown > 0) return;

        const damageAmount = this.config.meleeDamage * this.stats.getStat('damageMultiplier');

        for (const p of this.scene.getPlayers()) {
            if (!p.alive) continue;

            for (const seg of this.segments) {
                if (Phaser.Math.Distance.Between(p.x, p.y, seg.x, seg.y) <= seg.radius + p.radius) {
                    this.resetMeleeCooldown();
                    p.takeDamage(damageAmount, this);
                    const pushAngle = Phaser.Math.Angle.Between(seg.x, seg.y, p.x, p.y);
                    p.applyKnockback(pushAngle, this.config.meleeKnockback);
                    return;
                }
            }
        }
    }

    public getSegmentBlockPoint(x1: number, y1: number, x2: number, y2: number): { x: number; y: number } | null {
        const line = new Phaser.Geom.Line(x1, y1, x2, y2);

        let closestDist = Infinity;
        let closestPoint: { x: number; y: number } | null = null;

        for (const seg of this.segments) {

            const circle = new Phaser.Geom.Circle(seg.x, seg.y, seg.radius);
            const points = Phaser.Geom.Intersects.GetLineToCircle(line, circle);

            for (const pt of points) {

                const d = Phaser.Math.Distance.Between(x1, y1, pt.x, pt.y);

                if (d < closestDist) {
                    closestDist = d;
                    closestPoint = { x: pt.x, y: pt.y };
                }
            }
        }

        return closestPoint;
    }

    protected override resetState(): void {
        this.attackState = "idle";
        this.attackTimer = 0;
        this.telegraphGraphics.clear();
        this.lungeHitPlayers.clear();
    }

    protected override draw(): void {
        super.draw();
        const g = this.graphic;

        const strokeAlpha = this.isStaggered ? 0.45 : 0.9;

        // 1. Draw trailing segments from tail tip -> neck as directional triangles
        for (let i = this.segments.length - 1; i >= 0; i--) {
            const seg = this.segments[i];
            const leader = i === 0 ? { x: this.x, y: this.y } : this.segments[i - 1];
            const segAngle = Math.atan2(leader.y - seg.y, leader.x - seg.x);

            const ox = seg.x - this.x;
            const oy = seg.y - this.y;

            this.drawDirectionalTriangle(g, ox, oy, seg.radius * 1.25, segAngle, this.color, strokeAlpha);
        }

        // 2. Draw eye-less angular viper head (elongated diamond + inner core + mandibles)
        g.lineStyle(3, this.color, strokeAlpha);
        this.drawArrowheadHead(g, this.radius * 1.35, this.moveAngle, true);

        // Inner geometric core plate (matches BossArchitect's layered white wireframe)
        g.lineStyle(2, 0xffffff, this.isStaggered ? 0.35 : 0.85);
        this.drawArrowheadHead(g, this.radius * 0.72, this.moveAngle, false);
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

        // Sharp forward apex with swept-back rear corners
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

        g.lineStyle(2, color, alpha);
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
            { x: size * 1.25, y: 0 },          // Sharp snout tip
            { x: -size * 0.25, y: -size * 0.85 }, // Left cheek
            { x: -size * 0.95, y: 0 },          // Rear notch
            { x: -size * 0.25, y: size * 0.85 },  // Right cheek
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
