import { WeaponBase } from "./WeaponBase";
import { DirectionalBurstEntity } from "../Effects/DirectionalBurstEntity";
import { PRECISION_CONFIG } from "../../data/WeaponData";
import { PhysicsCast } from "../../utils/PhysicsCast";
import type { WeaponHitResult } from "../../types";

export class WeaponBurst extends WeaponBase {
    private static readonly CONE_SLOPE = 0.34;
    private static readonly CONE_SPREAD = Math.atan(WeaponBurst.CONE_SLOPE) * 2;

    protected executeFire(multiplier: number): void {
        const range = this.stats.range;
        const sweetRange = range * PRECISION_CONFIG.coneRangeRatio;
        const precisionSlope = WeaponBurst.CONE_SLOPE * PRECISION_CONFIG.coneAngleRatio;

        const castHits = PhysicsCast.overlapCone({
            x: this.attacker.x,
            y: this.attacker.y,
            angle: this.attacker.attackAngle,
            range,
            spread: WeaponBurst.CONE_SPREAD,
            targets: this.attacker.scene.getEnemies(),
            blockers: this.attacker.scene.mapController.wallGroup,
        });

        const hits: WeaponHitResult[] = castHits.map(({ target, along, across }) => {
            const distSq = along * along + across * across;
            const inCenterCone = along > 0 && across <= along * precisionSlope;
            const insideSweetRange = distSq <= sweetRange * sweetRange;

            return {
                enemy: target,
                isPrecision: inCenterCone && insideSweetRange,
            };
        });

        this.attacker.scene.effectsManager.addWeaponEffect(
            new DirectionalBurstEntity(
                this.attacker.scene,
                this.attacker.x,
                this.attacker.y,
                this.attacker.attackAngle,
                range + 20,
                this.attacker.color,
                0.2
            )
        );

        if (hits.length === 0) {
            this.resetPrecisionStreak();
            return;
        }

        hits.forEach((hit) => {
            const precisionMultiplier = this.getCurrentPrecisionMultiplier(hit.isPrecision);
            const finalDamage = this.stats.damage * multiplier * precisionMultiplier;
            const finalKnockback = this.stats.knockback * precisionMultiplier;

            hit.enemy.takeDamage(finalDamage, this.attacker, finalKnockback, hit.isPrecision);
        });

        this.recordHits(hits);
    }
}
