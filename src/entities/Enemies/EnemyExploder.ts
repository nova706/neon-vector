import Phaser from "phaser";
import { EnemyEntity } from "./EnemyEntity";

const CHARGE_SPEED = 0.72;

export class EnemyExploder extends EnemyEntity {

    private chargeRemaining: number | null = null;

    protected override updateMovement(): void {
        const target = this.currentTarget;
        if (!target) {
            this.body.setVelocity(0, 0);
            return;
        }

        const speed = this.stats.getStat("moveSpeed") * (this.chargeRemaining === null ? 1 : CHARGE_SPEED);
        const attackRange = this.radius + target.radius;
        this.moveTowardsPoint(target.x, target.y, speed, attackRange);
    }

    protected override updateBehavior(delta: number): void {
        const target = this.currentTarget;

        if (!target) {
            this.chargeRemaining = null;
        } else {
            const attack = this.getAttackByKey("explode");
            const chargeDistance = attack.range + 20;
            const distance = Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y);

            if (this.chargeRemaining === null && distance <= chargeDistance) {
                this.chargeRemaining = attack.chargeTime!;
            } else if (this.chargeRemaining !== null && distance > chargeDistance && this.chargeRemaining > attack.chargeTime! * 0.5) {
                this.chargeRemaining = null;
            }
        }

        if (this.chargeRemaining === null) return;

        this.chargeRemaining = Math.max(0, this.chargeRemaining - delta);
        if (this.chargeRemaining === 0) {
            this.handleDeath();
        }
    }

    protected override onDeath(): void {
        const attack = this.getAttackByKey("explode");
        const damage = attack.damage * this.stats.getStat('damageMultiplier');
        this.scene.explodeAt(this.x, this.y, attack.range, damage, this.color);
    }

    protected override draw(): void {
        super.draw();

        const attack = this.getAttackByKey("explode");

        this.graphic.lineStyle(3, this.color, 0.5);
        this.graphic.strokeCircle(0, 0, attack.range);

        if (this.chargeRemaining === null) {
            return;
        }

        const progress = 1 - this.chargeRemaining / attack.chargeTime!;
        const pulse = 0.5 + Math.sin(progress * Math.PI * 12) * 0.15;

        this.graphic.fillStyle(this.color, 0.12 + progress * 0.15);
        this.graphic.fillCircle(0, 0, this.radius + 5 + progress * 5);

        this.graphic.lineStyle(2, 0xffffff, pulse * 0.8);
        this.graphic.strokeCircle(0, 0, this.radius + 8);
    }
}
