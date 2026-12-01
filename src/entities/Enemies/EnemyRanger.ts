import Phaser from "phaser";
import { EnemyEntity } from "./EnemyEntity";
import { PhysicsCast } from "../../utils/PhysicsCast";

export class EnemyRanger extends EnemyEntity {
    
    protected override updateMovement(): void {
        const target = this.currentTarget;
        if (!target) {
            this.body.setVelocity(0, 0);
            return;
        }

        const attack = this.getAttackByKey("ranged_beam");
        const speed = this.stats.getStat("moveSpeed");
        const retreatRange = attack.range / 2;
        this.moveTowardsPoint(target.x, target.y, speed, attack.range, retreatRange);
    }

    protected override updateBehavior(_delta: number): void {
        if (this.aiState === "CHASE" || this.attackCooldown > 0) return;

        const target = this.currentTarget;
        if (!target) return;

        const attack = this.getAttackByKey("ranged_beam");
        const distance = Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y);
        const canSee = PhysicsCast.hasLineOfSight(this.x, this.y, target.x, target.y, this.scene.mapController.wallGroup);

        if (distance > attack.range + 20 || !canSee) return;

        this.resetAttackCooldown(attack);
        this.scene.effectsManager.addProjectile(
            this.x,
            this.y,
            Math.cos(this.attackAngle), // TODO: Unsure if attackAngle is correct here
            Math.sin(this.attackAngle),
            distance,
            this.color,
            0.12
        );
        const damageAmount = attack.damage * this.stats.getStat('damageMultiplier');
        target.takeDamage(damageAmount, this);
    }
}
