import Phaser from "phaser";
import { BOSS_REGISTRY } from "../../data/BossData";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { BossBase } from "./BossBase";
import type { EnemyAttack } from "../../data/EnemyData";

type SingularityAttack = "drift" | "gravity_pull" | "pod_summon";

export class BossSingularity extends BossBase {
    private triAngle = 0;
    private attackState: SingularityAttack = "drift";
    private attackTimer = 0;
    private pullStrength = 170;

    private pullAttack: EnemyAttack;
    private spawnExplodersAttack: EnemyAttack;

    protected override get shouldTrackTarget(): boolean {
        return this.attackState === "drift";
    }

    constructor(scene: NeonVectorScene, x: number, y: number, wave: number, playerCount: number) {
        super(scene, x, y, BOSS_REGISTRY.singularity, wave, playerCount);
        this.pullAttack = this.getAttackByKey("pull");
        this.spawnExplodersAttack = this.getAttackByKey("spawnExploders");
    }

    public override update(delta: number): void {
        if (!this.alive) return;
        this.triAngle += delta * (this.isStaggered ? 0.4 : 1.8);
        super.update(delta);
    }

    protected override updateBehavior(delta: number): void {
        if (this.attackState === "drift") {
            if (this.attackCooldown > 0 || !this.currentTarget) return;

            if (Math.random() < 0.6) {
                this.attackState = "gravity_pull";
                this.attackTimer = this.pullAttack.duration!;
            } else {
                this.attackState = "pod_summon";
                this.attackTimer = this.spawnExplodersAttack.chargeTime!;
            }
            return;
        }

        this.attackTimer -= delta;

        if (this.attackState === "gravity_pull") {
            const collapseRadius = this.pullAttack.range;
            this.telegraphGraphics.clear();
            this.telegraphGraphics.lineStyle(2, this.color, 0.5);
            this.telegraphGraphics.strokeCircle(this.x, this.y, collapseRadius / 2);
            this.telegraphGraphics.strokeCircle(this.x, this.y, collapseRadius);

            // Apply gentle inward gravitational pull to players within range
            for (const player of this.scene.getPlayers()) {
                if (!player.alive) continue;
                const dist = Phaser.Math.Distance.Between(player.x, player.y, this.x, this.y);
                if (dist > 20 && dist < collapseRadius) {
                    const pullAngle = Phaser.Math.Angle.Between(player.x, player.y, this.x, this.y);
                    player.x += Math.cos(pullAngle) * this.pullStrength * delta;
                    player.y += Math.sin(pullAngle) * this.pullStrength * delta;
                }
            }

            if (this.attackTimer <= 0) {
                this.telegraphGraphics.clear();
                this.scene.effectsManager.addExpandingRing(this.x, this.y, collapseRadius, this.color, 0.35);
                this.scene.effectsManager.emitParticles(this.x, this.y, this.color, 26);
                const finalDamage = this.pullAttack.damage * this.stats.getStat("damageMultiplier");
                this.damagePlayersInRadius(this.x, this.y, collapseRadius, finalDamage, this.pullAttack.knockback, 0.6);
                this.attackState = "drift";
                this.resetAttackCooldown(this.pullAttack);
            }
        } else if (this.attackState === "pod_summon") {
            if (this.attackTimer <= 0) {
                this.scene.effectsManager.addExpandingRing(this.x, this.y, 90, 0xffffff, 0.25);
                this.scene.spawnEnemy("exploder");
                this.scene.spawnEnemy("exploder");
                this.attackState = "drift";
                this.resetAttackCooldown(this.spawnExplodersAttack);
            }
        }
    }

    protected override updateMovement(): void {
        if (this.attackState !== "drift" || !this.currentTarget) {
            this.body.setVelocity(0, 0);
            return;
        }

        const speed = this.stats.getStat("moveSpeed");
        this.moveTowardsPoint(this.currentTarget.x, this.currentTarget.y, speed, 220, 110);
    }

    protected override resetState(): void {
        this.attackState = "drift";
        this.attackTimer = 0;
    }

    protected override draw(): void {
        const g = this.graphic;
        g.clear();

        // Pulsing core
        const pulse = this.radius * 0.45 + Math.sin(this.scene.time.now * 0.01) * 3;
        g.fillStyle(this.color, 0.85);
        g.fillCircle(0, 0, pulse);

        // Two counter-rotating triangles
        g.lineStyle(2.5, this.color, 1);
        this.strokeTriangle(g, this.radius * 1.15, this.triAngle);
        g.lineStyle(2, 0xffffff, 0.8);
        this.strokeTriangle(g, this.radius * 1.15, -this.triAngle + Math.PI / 3);

        if (this.isImmune) {
            g.lineStyle(2.5, 0xffffff, 0.7);
            g.strokeCircle(0, 0, this.radius + 10);
        }
    }

    private strokeTriangle(g: Phaser.GameObjects.Graphics, r: number, angle: number): void {
        g.beginPath();
        for (let i = 0; i < 3; i++) {
            const a = angle + (i * Math.PI * 2) / 3;
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
        }
        g.closePath();
        g.strokePath();
    }
}
