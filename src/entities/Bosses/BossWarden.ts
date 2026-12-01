import Phaser from "phaser";
import { BOSS_REGISTRY } from "../../data/BossData";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { BossBase } from "./BossBase";
import type { EnemyAttack } from "../../data/EnemyData";
import type { PlayerEntity } from "../PlayerEntity";
import { PhysicsCast } from "../../utils/PhysicsCast";

type WardenAttack = "chase" | "dash_telegraph" | "dashing" | "slam_telegraph";

export class BossWarden extends BossBase {
    private orbitAngle = 0;
    private attackState: WardenAttack = "chase";
    private attackTimer = 0;
    private dashAngle = 0;
    private dashEndX = 0;
    private dashEndY = 0;
    private dashTravelDist = 0;
    private dashSpeed = 700;

    private dashAttack: EnemyAttack;
    private slamAttack: EnemyAttack;

    protected override get shouldTrackTarget(): boolean {
        return this.attackState === "chase";
    }

    constructor(scene: NeonVectorScene, x: number, y: number, wave: number, playerCount: number) {
        super(scene, x, y, BOSS_REGISTRY.warden, wave, playerCount);
        this.dashAttack = this.getAttackByKey("dash");
        this.slamAttack = this.getAttackByKey("slam");
    }

    public override update(delta: number): void {
        if (!this.alive) return;
        this.orbitAngle += delta * (this.isStaggered ? 0.5 : 2.2);
        super.update(delta);
    }

    protected override updateBehavior(delta: number): void {
        if (this.attackState === "chase") {
            const target = this.currentTarget;
            if (!target || this.attackCooldown > 0) return;

            const dist = Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y);
            if (dist < this.slamAttack.range) {
                this.attackState = "slam_telegraph";
                this.attackTimer = this.slamAttack.chargeTime!;
            } else {
                this.dashAngle = this.attackAngle;
                const dashCast = PhysicsCast.raycast({
                    x: this.x,
                    y: this.y,
                    angle: this.dashAngle,
                    range: this.dashAttack.range,
                    radius: this.radius,
                    blockers: this.scene.mapController.wallGroup,
                });

                this.dashEndX = dashCast.endX;
                this.dashEndY = dashCast.endY;
                this.dashTravelDist = dashCast.distance;

                this.attackState = "dash_telegraph";
                this.attackTimer = this.dashAttack.chargeTime!;
            }
            return;
        }

        this.attackTimer -= delta;

        if (this.attackState === "dash_telegraph") {
            this.telegraphGraphics.clear();
            // Wide translucent lane matching boss hitbox diameter, clipped at wall
            this.telegraphGraphics.lineStyle(this.radius * 2, this.color, 0.14);
            this.telegraphGraphics.lineBetween(this.x, this.y, this.dashEndX, this.dashEndY);
            // Crisp center aim vector
            this.telegraphGraphics.lineStyle(3, this.color, 0.75);
            this.telegraphGraphics.lineBetween(this.x, this.y, this.dashEndX, this.dashEndY);

            if (this.attackTimer <= 0) {
                this.telegraphGraphics.clear();
                if (this.dashTravelDist <= 1) {
                    this.attackState = "chase";
                    this.resetAttackCooldown(this.dashAttack);
                    return;
                }
                this.attackState = "dashing";
                this.attackTimer = this.dashTravelDist / this.dashSpeed;
            }
        } else if (this.attackState === "dashing") {
            const hitWall = !this.body.blocked.none;
            if (this.attackTimer <= 0 || hitWall) {
                this.body.setVelocity(0, 0);
                this.body.setMaxVelocity(this.maxSpeed, this.maxSpeed);
                this.attackState = "chase";
                this.resetAttackCooldown(this.dashAttack);
            }
        } else if (this.attackState === "slam_telegraph") {
            this.telegraphGraphics.clear();
            this.telegraphGraphics.lineStyle(2.5, this.color, 0.7);
            this.telegraphGraphics.fillStyle(this.color, 0.14);
            this.telegraphGraphics.fillCircle(this.x, this.y, this.slamAttack.range);
            this.telegraphGraphics.strokeCircle(this.x, this.y, this.slamAttack.range);

            if (this.attackTimer <= 0) {
                this.telegraphGraphics.clear();
                this.scene.effectsManager.addExpandingRing(this.x, this.y, this.slamAttack.range, this.color, 0.35);
                this.scene.effectsManager.emitParticles(this.x, this.y, this.color, 24);
                const finalDamage = this.slamAttack.damage * this.stats.getStat("damageMultiplier");
                this.damagePlayersInRadius(this.x, this.y, this.slamAttack.range, finalDamage, this.slamAttack.knockback);
                this.attackState = "chase";
                this.resetAttackCooldown(this.slamAttack);
            }
        }
    }

    protected override updateMovement(): void {
        if (this.attackState === "chase") {
            const target = this.currentTarget;
            if (!target) {
                this.body.setVelocity(0, 0);
                return;
            }
            const speed = this.stats.getStat("moveSpeed");
            this.moveTowardsPoint(target.x, target.y, speed, this.radius + target.radius);
        } else if (this.attackState === "dashing") {
            this.body.setMaxVelocity(this.dashSpeed, this.dashSpeed);
            this.body.setVelocity(Math.cos(this.dashAngle) * this.dashSpeed, Math.sin(this.dashAngle) * this.dashSpeed);
        } else {
            this.body.setVelocity(0, 0);
        }
    }

    protected override resetState(): void {
        this.body.setMaxVelocity(this.maxSpeed, this.maxSpeed);
        this.attackState = "chase";
        this.attackTimer = 0;
        this.dashTravelDist = 0;
    }

    public override onTouchPlayer(player: PlayerEntity): void {
        if (!player.alive) return;

        // If dashing, do much more damage
        if (this.attackState === "dashing") {
            if (this.meleeCooldown > 0) return;

            this.resetMeleeCooldown();
            const damageAmount = this.dashAttack.damage * this.stats.getStat("damageMultiplier");
            player.takeDamage(damageAmount, this, this.dashAttack.knockback);
            return;
        }

        // Fallback to normal attack if not dashing
        super.onTouchPlayer(player);
    }

    protected override draw(): void {
        const g = this.graphic;
        g.clear();

        // Heavy hexagon body
        g.lineStyle(3.5, this.color, 1);
        g.fillStyle(this.color, 0.3);
        g.beginPath();
        for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            const px = Math.cos(a) * this.radius;
            const py = Math.sin(a) * this.radius;
            i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
        }
        g.closePath();
        g.fillPath();
        g.strokePath();

        // 3 Orbiting shield arcs
        g.lineStyle(3, 0xffffff, 0.85);
        for (let i = 0; i < 3; i++) {
            const a = this.orbitAngle + (i * Math.PI * 2) / 3;
            g.beginPath();
            g.arc(0, 0, this.radius + 10, a - 0.35, a + 0.35);
            g.strokePath();
        }

        if (this.isImmune) {
            g.lineStyle(2.5, 0xffffff, 0.7);
            g.strokeCircle(0, 0, this.radius + 10);
        }
    }
}
