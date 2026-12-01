import Phaser from "phaser";
import { EnemyEntity } from "./EnemyEntity";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import type { EnemySeeker } from "./EnemySeeker";
import { ROOM_HEIGHT, ROOM_WIDTH } from "../../boot/phaserConfig";
import type { EnemyType, BossType } from "../../data/EnemyData";

export class EnemySeekerNest extends EnemyEntity {
    private static readonly MAX_TRIGGER_RANGE = Math.hypot(ROOM_WIDTH, ROOM_HEIGHT);

    private triggered = false;
    private expandElapsed = 0;
    private chargeRemaining = 0;
    private currentTriggerRange: number;

    protected override get shouldTrackTarget(): boolean {
        return !this.triggered;
    }

    constructor(scene: NeonVectorScene,
                x: number,
                y: number,
                readonly type: EnemyType | BossType,
                wave: number,
                playerCount: number) {
                    
        super(scene, x, y, "seeker_nest", wave, playerCount);
        this.body.setImmovable(true);
        this.body.pushable = false;
        this.currentTriggerRange = this.getAttackByKey("trigger").range;
    }

    public override applyKnockback(_angle: number, _force: number): void {}

    protected override updateMovement(): void {
        this.body.setVelocity(0, 0);
    }

    protected override updateBehavior(delta: number): void {
        const triggerAttack = this.getAttackByKey("trigger");

        if (!this.triggered) {
            const expandDuration = triggerAttack.duration ?? 10;
            this.expandElapsed = Math.min(expandDuration, this.expandElapsed + delta);
            const t = expandDuration > 0 ? this.expandElapsed / expandDuration : 1;

            this.currentTriggerRange = Phaser.Math.Linear(
                triggerAttack.range,
                EnemySeekerNest.MAX_TRIGGER_RANGE,
                t
            );

            const target = this.currentTarget;
            const dist = target
                ? Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y)
                : Infinity;

            if (dist <= this.currentTriggerRange || t >= 1) {
                this.triggered = true;
                this.chargeRemaining = triggerAttack.chargeTime ?? 1.4;
            }
            return;
        }

        this.chargeRemaining -= delta;
        if (this.chargeRemaining <= 0) {
            this.spawnSeekers();
        }
    }

    private spawnSeekers(): void {
        const livingPlayers = Phaser.Utils.Array.Shuffle(
            this.scene.getPlayers().filter((p) => p.alive)
        );
        const count = Math.max(1, livingPlayers.length);

        this.scene.effectsManager.addExpandingRing(this.x, this.y, 70, this.color, 0.3);
        this.scene.effectsManager.emitParticles(this.x, this.y, this.color, 14);

        for (let i = 0; i < count; i++) {
            const assignedPlayer = livingPlayers[i];
            const angle = assignedPlayer
                ? Phaser.Math.Angle.Between(this.x, this.y, assignedPlayer.x, assignedPlayer.y)
                : (Math.PI * 2 * i) / count;

            const spawnX = this.x + Math.cos(angle) * 16;
            const spawnY = this.y + Math.sin(angle) * 16;
            const seeker = this.scene.spawnEnemyAt("seeker", spawnX, spawnY) as EnemySeeker;
            if (assignedPlayer) {
                seeker.setPreferredTarget(assignedPlayer);
            }
        }

        this.handleDeath();
    }

    protected override draw(): void {
        const g = this.graphic;
        g.clear();

        const triggerAttack = this.getAttackByKey("trigger");
        const chargeTime = triggerAttack.chargeTime ?? 1.4;
        const chargeProgress = this.triggered
            ? Phaser.Math.Clamp(1 - this.chargeRemaining / chargeTime, 0, 1)
            : 0;

        // Expanding proximity perimeter (brightens slightly as it grows)
        const expandDuration = triggerAttack.duration ?? 10;
        const expandRatio = expandDuration > 0 ? this.expandElapsed / expandDuration : 1;
        g.lineStyle(1.5, this.color, this.triggered ? 0.55 : 0.2 + expandRatio * 0.25);
        g.strokeCircle(0, 0, this.currentTriggerRange);

        // Inner charge fill once triggered
        if (this.triggered) {
            g.fillStyle(this.color, 0.15 + chargeProgress * 0.25);
            g.fillCircle(0, 0, this.radius + chargeProgress * 14);
        }

        // Core nest body
        g.lineStyle(2.5, this.color, 1);
        g.fillStyle(this.color, 0.25);
        g.fillCircle(0, 0, this.radius);
        g.strokeCircle(0, 0, this.radius);
    }
}
