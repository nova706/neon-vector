import Phaser from "phaser";
import { WeaponBase } from "./WeaponBase";
import { BeamEntity } from "../Effects/BeamEntity";
import { PRECISION_CONFIG } from "../../data/WeaponData";
import { PhysicsCast } from "../../utils/PhysicsCast";
import type { WeaponHitResult } from "../../types";

export class WeaponChain extends WeaponBase {
    protected executeFire(multiplier: number): void {
        const range = this.stats.range;
        const wallGroup = this.attacker.scene.mapController.wallGroup;
        const possibleTargets = this.attacker.scene
            .getEnemies()
            .filter((enemy) => enemy.alive && !enemy.stats.hasTag("invulnerable"));

        // 1. Primary shot (stops at first enemy or wall)
        const primaryCast = PhysicsCast.raycast({
            x: this.attacker.x,
            y: this.attacker.y,
            angle: this.attacker.attackAngle,
            range,
            radius: 18,
            targets: possibleTargets,
            blockers: wallGroup,
            stopAtFirstHit: true,
        });

        const firstCastHit = primaryCast.hits[0];
        const endX = firstCastHit ? firstCastHit.target.x : primaryCast.endX;
        const endY = firstCastHit ? firstCastHit.target.y : primaryCast.endY;

        let beam = new BeamEntity(
            this.attacker.scene,
            this.attacker.x,
            this.attacker.y,
            endX,
            endY,
            1,
            0,
            this.attacker.color,
            0.5
        );
        this.attacker.scene.effectsManager.addWeaponEffect(beam);

        if (!firstCastHit) {
            this.resetPrecisionStreak();
            return;
        }

        const hit: WeaponHitResult = {
            enemy: firstCastHit.target,
            isPrecision:
                firstCastHit.across <=
                Math.max(PRECISION_CONFIG.radiusBuffer, (firstCastHit.target.radius ?? 0) * 0.3),
        };

        let previous = hit.enemy;
        const chained = new Set<string>([previous.id]);
        const chainRange = this.stats.chainRange || 100;
        const falloff = this.stats.chainFalloff || 0.5;
        const chainCount = this.stats.chainCount || 2;

        const precisionMultiplier = this.getCurrentPrecisionMultiplier(hit.isPrecision);
        const finalDamage = this.stats.damage * multiplier * precisionMultiplier;
        const finalKnockback = this.stats.knockback * precisionMultiplier;
        hit.enemy.takeDamage(finalDamage, this.attacker, finalKnockback, hit.isPrecision);

        // 2. Chain arcs (nearest unchained enemy within chainRange + clear line of sight)
        for (let count = 0; count < chainCount; count += 1) {
            const nextHit = PhysicsCast.overlapCircle({
                x: previous.x,
                y: previous.y,
                range: chainRange,
                targets: possibleTargets,
                blockers: wallGroup,
                filter: (enemy) => !chained.has(enemy.id),
            });

            if (!nextHit[0]) break;

            const next = nextHit[0].target;
            beam = new BeamEntity(
                this.attacker.scene,
                previous.x,
                previous.y,
                next.x,
                next.y,
                1,
                0,
                this.attacker.color,
                0.5
            );
            this.attacker.scene.effectsManager.addWeaponEffect(beam);

            const falloffMultiplier = Math.pow(falloff, count + 1);
            next.takeDamage(
                finalDamage * falloffMultiplier,
                this.attacker,
                finalKnockback * falloffMultiplier
            );

            chained.add(next.id);
            previous = next;
        }

        // Only the first enemy hit counts towards precision, and the chain shares the precision damage
        this.recordHit(hit);
    }

    public override draw(graphics: Phaser.GameObjects.Graphics): void {
        if (this.stats.chargeTime && this.chargeTimer > 0 && this.chargeTimer < this.stats.chargeTime) {
            const sightline = PhysicsCast.raycast({
                x: this.attacker.x,
                y: this.attacker.y,
                angle: this.attacker.attackAngle,
                range: this.stats.range,
                blockers: this.attacker.scene.mapController.wallGroup,
            });

            const t = Phaser.Math.Clamp(this.chargeTimer / this.stats.chargeTime, 0, 1);
            const alpha = Phaser.Math.Linear(0, 0.7, t);

            graphics.lineStyle(1, this.attacker.color, alpha);
            graphics.lineBetween(0, 0, sightline.endX - this.attacker.x, sightline.endY - this.attacker.y);
        }
    }
}
