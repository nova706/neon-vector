import { EnemyEntity } from "./EnemyEntity";

export class EnemyChaser extends EnemyEntity {

    protected override updateMovement(): void {
        const target = this.currentTarget;
        if (!target) {
            this.body.setVelocity(0, 0);
            return;
        }

        const speed = this.stats.getStat("moveSpeed");
        const attackRange = this.radius + target.radius;
        this.moveTowardsPoint(target.x, target.y, speed, attackRange);
    }
}
