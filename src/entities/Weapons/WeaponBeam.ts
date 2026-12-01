import { WeaponBase } from "./WeaponBase";
import { PRECISION_CONFIG } from "../../data/WeaponData";
import { PhysicsCast } from "../../utils/PhysicsCast";
import type { WeaponHitResult } from "../../types";

export class WeaponBeam extends WeaponBase {
    protected executeFire(multiplier: number): void {
        const dx = Math.cos(this.attacker.attackAngle);
        const dy = Math.sin(this.attacker.attackAngle);
        const range = this.stats.range;

        const beam = PhysicsCast.raycast({
            x: this.attacker.x,
            y: this.attacker.y,
            angle: this.attacker.attackAngle,
            range,
            radius: 18,
            targets: this.attacker.scene.getEnemies(),
            blockers: this.attacker.scene.mapController.wallGroup,
            stopAtFirstHit: false,
        });

        // Visual beam stops cleanly at beam.distance (clipped by walls)
        this.attacker.scene.effectsManager.addProjectile(
            this.attacker.x,
            this.attacker.y,
            dx,
            dy,
            beam.distance,
            this.attacker.color,
            0.12
        );

        const hits: WeaponHitResult[] = beam.hits.map(({ target, across }) => ({
            enemy: target,
            isPrecision: across <= Math.max(PRECISION_CONFIG.radiusBuffer, (target.radius ?? 0) * 0.3),
        }));

        if (hits.length === 0) {
            this.resetPrecisionStreak();
            return;
        }

        const baseDamage = this.stats.damage * multiplier;
        const precisionMultiplier = this.getCurrentPrecisionMultiplier(hits[0].isPrecision);
        const firstHitDamage = baseDamage * precisionMultiplier;
        const firstHitKnockback = this.stats.knockback * precisionMultiplier;

        hits.forEach((hit, index) => {
            const isFirst = index === 0;
            const damage = isFirst ? firstHitDamage : baseDamage;
            const knockback = isFirst ? firstHitKnockback : this.stats.knockback;
            hit.enemy.takeDamage(damage, this.attacker, knockback, isFirst && hit.isPrecision);
        });

        // Only the first enemy hit counts for precision (over-penetration does not count)
        this.recordHit(hits[0]);
    }
}
