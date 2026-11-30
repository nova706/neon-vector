import Phaser from "phaser";
import { BOSS_REGISTRY } from "../../data/BossData";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { BossBase } from "./BossBase";
import type { EnemyAttack } from "../../data/EnemyData";
import { getWalkablePoint } from "../../systems/rooms/RoomGeometry";
import { ROOM_WIDTH } from "../../boot/phaserConfig";

type ArchitectAttack = "idle" | "meteor_storm" | "beam_telegraph" | "beam_firing";

interface MeteorStrike {
    x: number;
    y: number;
    timer: number;
    maxTime: number;
}

export class BossArchitect extends BossBase {
    private spinAngle = 0;
    private attackState: ArchitectAttack = "idle";
    private attackTimer = 0;
    private beamAngle = 0;

    private activeMeteors: MeteorStrike[] = [];
    private meteorSpawnTimer = 0;
    private meteorIndex = 0;
    private meteorSpawnRate = 0.3;

    private laserSpeed = 0.8;
    private beamDirection = 1;

    private meteorsAttack: EnemyAttack;
    private lasersAttack: EnemyAttack;

    protected override get shouldTrackTarget(): boolean {
        return this.attackState === "idle";
    }

    constructor(scene: NeonVectorScene, x: number, y: number, wave: number, playerCount: number) {
        super(scene, x, y, BOSS_REGISTRY.architect, wave, playerCount);
        this.meteorsAttack = this.getAttackByKey("meteors");
        this.lasersAttack = this.getAttackByKey("lasers");
    }

    public override update(delta: number): void {
        if (!this.alive) return;
        this.spinAngle += delta * (this.isStaggered ? 0.3 : 1.4);
        super.update(delta);
    }

    protected override updateBehavior(delta: number): void {
        if (this.attackState === "idle") {
            const target = this.currentTarget;
            if (!target || this.attackCooldown > 0) return;

            if (Math.random() < 0.5) {
                this.startMeteorStorm();
            } else {
                this.beamDirection = Phaser.Math.RND.sign();
                this.startBeamTelegraph();
            }
            return;
        }

        this.attackTimer -= delta;

        if (this.attackState === "meteor_storm") {
            this.updateMeteorStorm(delta);
        } else if (this.attackState === "beam_telegraph") {
            this.renderBeamLines(false);
            if (this.attackTimer <= 0) {
                this.attackState = "beam_firing";
                this.attackTimer = this.lasersAttack.duration!;
            }
        } else if (this.attackState === "beam_firing") {
            this.beamAngle += delta * this.laserSpeed * this.beamDirection;
            this.renderBeamLines(true);
            this.checkBeamHits(delta);
            if (this.attackTimer <= 0) {
                this.finishAttack(this.lasersAttack);
            }
        }
    }

    protected override updateMovement(): void {
        if (this.attackState !== "idle" || !this.currentTarget) {
            this.body.setVelocity(0, 0);
            return;
        }

        const speed = this.stats.getStat("moveSpeed");
        this.moveTowardsPoint(this.currentTarget.x, this.currentTarget.y, speed, 260, 140);
    }

    protected override resetState(): void {
        this.attackState = "idle";
        this.attackTimer = 0;
        this.activeMeteors = [];
    }

    private startMeteorStorm(): void {
        this.attackState = "meteor_storm";
        this.attackTimer = this.meteorsAttack.duration!;
        this.activeMeteors = [];
        this.meteorSpawnTimer = 0; // Spawn first meteor immediately
        this.meteorIndex = 0;
    }

    private updateMeteorStorm(delta: number): void {
        const radius = this.meteorsAttack.damageArea!;
        const fuseTime = this.meteorsAttack.chargeTime!;

        if (this.attackTimer > 0) {
            this.meteorSpawnTimer -= delta;
            if (this.meteorSpawnTimer <= 0) {
                this.meteorSpawnTimer = this.meteorSpawnRate;
                this.spawnSingleMeteor(radius, fuseTime);
            }
        }

        this.telegraphGraphics.clear();
        const finalDamage = this.meteorsAttack.damage * this.stats.getStat("damageMultiplier");

        for (let i = this.activeMeteors.length - 1; i >= 0; i--) {
            const m = this.activeMeteors[i];
            m.timer -= delta;

            if (m.timer <= 0) {
                this.scene.effectsManager.addExpandingRing(m.x, m.y, radius, this.color, 0.3);
                this.scene.effectsManager.emitParticles(m.x, m.y, this.color, 14);
                this.damagePlayersInRadius(m.x, m.y, radius, finalDamage, this.meteorsAttack.knockback);
                this.activeMeteors.splice(i, 1);
            } else {
                const progress = 1 - m.timer / m.maxTime;
                this.telegraphGraphics.lineStyle(2, this.color, 0.55);
                this.telegraphGraphics.strokeCircle(m.x, m.y, radius);
                this.telegraphGraphics.fillStyle(this.color, 0.12 + progress * 0.2);
                this.telegraphGraphics.fillCircle(m.x, m.y, radius * progress);
            }
        }

        if (this.attackTimer <= 0 && this.activeMeteors.length === 0) {
            this.finishAttack(this.meteorsAttack);
        }
    }

    private spawnSingleMeteor(radius: number, fuseTime: number): void {
        const livingPlayers = this.scene.getPlayers().filter((p) => p.alive);
        const origin = this.scene.activeRoomOrigin;
        const walkable = this.scene.activeLayout.walkable;

        let pos = getWalkablePoint(walkable, origin, ROOM_WIDTH, radius);

        if (livingPlayers.length > 0 && this.meteorIndex % 3 === 0) {
            const target = Phaser.Utils.Array.GetRandom(livingPlayers);
            const jitterAngle = Math.random() * Math.PI * 2;
            const jitterDist = Phaser.Math.Between(15, 65);
            pos = {
                x: target.x + Math.cos(jitterAngle) * jitterDist,
                y: target.y + Math.sin(jitterAngle) * jitterDist,
            };
        }

        this.meteorIndex++;
        this.activeMeteors.push({ x: pos.x, y: pos.y, timer: fuseTime, maxTime: fuseTime });
    }

    private startBeamTelegraph(): void {
        this.attackState = "beam_telegraph";
        this.attackTimer = this.lasersAttack.chargeTime!;
        this.beamAngle = this.attackAngle + Math.PI / 4;
    }

    private renderBeamLines(active: boolean): void {
        this.telegraphGraphics.clear();
        const beamLength = 900;
        this.telegraphGraphics.lineStyle(active ? 14 : 2, active ? 0xff4d6d : this.color, active ? 0.85 : 0.45);

        for (let i = 0; i < 4; i++) {
            const a = this.beamAngle + (i * Math.PI) / 2;
            this.telegraphGraphics.lineBetween(
                this.x,
                this.y,
                this.x + Math.cos(a) * beamLength,
                this.y + Math.sin(a) * beamLength
            );
        }
    }

    private checkBeamHits(delta: number): void {
        const beamLength = 900;
        const finalDamage = this.lasersAttack.damage * this.stats.getStat("damageMultiplier");

        for (const player of this.scene.getPlayers()) {
            if (!player.alive) continue;
            const rx = player.x - this.x;
            const ry = player.y - this.y;

            for (let i = 0; i < 4; i++) {
                const a = this.beamAngle + (i * Math.PI) / 2;
                const dx = Math.cos(a);
                const dy = Math.sin(a);
                const along = rx * dx + ry * dy;
                const across = Math.abs(rx * dy - ry * dx);

                if (along > 0 && along < beamLength && across <= 18) {
                    player.takeDamage(finalDamage * delta, this);
                }
            }
        }
    }

    private finishAttack(attack: EnemyAttack): void {
        this.telegraphGraphics.clear();
        this.attackState = "idle";
        this.resetAttackCooldown(attack);
    }

    protected override draw(): void {
        const g = this.graphic;
        g.clear();

        // Outer rotating square
        g.lineStyle(3, this.color, 1);
        this.strokeRotatedRect(g, this.radius * 1.4, this.spinAngle);

        // Counter-rotating inner diamond
        g.lineStyle(2, 0xffffff, 0.85);
        this.strokeRotatedRect(g, this.radius * 0.9, -this.spinAngle * 1.5);

        // Core
        g.fillStyle(this.isImmune ? 0xffffff : this.color, 0.8);
        g.fillCircle(0, 0, 10);

        if (this.isImmune) {
            g.lineStyle(2.5, 0xffffff, 0.7);
            g.strokeCircle(0, 0, this.radius + 10);
        }
    }

    private strokeRotatedRect(g: Phaser.GameObjects.Graphics, size: number, angle: number): void {
        const half = size * 0.5;
        const corners = [
            { x: -half, y: -half },
            { x: half, y: -half },
            { x: half, y: half },
            { x: -half, y: half },
        ].map((p) => ({
            x: p.x * Math.cos(angle) - p.y * Math.sin(angle),
            y: p.x * Math.sin(angle) + p.y * Math.cos(angle),
        }));

        g.beginPath();
        g.moveTo(corners[0].x, corners[0].y);
        for (let i = 1; i < corners.length; i++) g.lineTo(corners[i].x, corners[i].y);
        g.closePath();
        g.strokePath();
    }
}
