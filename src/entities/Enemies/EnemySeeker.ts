import { EnemyEntity } from "./EnemyEntity";
import type { PlayerEntity } from "../PlayerEntity";
import type { EnemySeekerCage } from "./EnemySeekerCage";

export class EnemySeeker extends EnemyEntity {
    
    protected override get shouldTrackTarget(): boolean {
        return !this.isValidTarget(this.currentTarget);
    }

    public setPreferredTarget(player: PlayerEntity): void {
        this.currentTarget = player;
        this.setAttackAngle(player);
    }

    protected override updateMovement(): void {
        const target = this.currentTarget;
        if (!target) {
            this.body.setVelocity(0, 0);
            return;
        }

        const speed = this.stats.getStat("moveSpeed");
        this.moveTowardsPoint(target.x, target.y, speed, 0);
    }

    public override onTouchPlayer(player: PlayerEntity): void {
        if (!this.alive || !player.alive) return;

        const damage = this.config.meleeDamage * this.stats.getStat("damageMultiplier");
        if (damage > 0) {
            player.takeDamage(damage, this, 0);
        }

        const alreadyCaged = this.scene
            .getEnemies()
            .some((e): e is EnemySeekerCage => e.alive && e.type === "seeker_cage" && (e as EnemySeekerCage).trappedPlayer === player);

        if (!alreadyCaged) {
            const cage = this.scene.spawnEnemyAt("seeker_cage", player.x, player.y) as EnemySeekerCage;
            cage.bindToPlayer(player);
        }

        this.scene.effectsManager.emitParticles(player.x, player.y, this.color, 12);
        this.handleDeath();
    }

    protected override draw(): void {
        const g = this.graphic;
        g.clear();

        const cos = Math.cos(this.attackAngle);
        const sin = Math.sin(this.attackAngle);
        const r = this.radius;

        g.lineStyle(2, this.color, 1);
        g.fillStyle(this.color, 0.35);
        g.beginPath();
        g.moveTo(cos * r * 1.4, sin * r * 1.4);
        g.lineTo(-cos * r - sin * r * 0.8, -sin * r + cos * r * 0.8);
        g.lineTo(-cos * r * 0.5, -sin * r * 0.5);
        g.lineTo(-cos * r + sin * r * 0.8, -sin * r - cos * r * 0.8);
        g.closePath();
        g.fillPath();
        g.strokePath();
    }
}
