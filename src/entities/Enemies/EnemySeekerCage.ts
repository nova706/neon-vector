import Phaser from "phaser";
import { EnemyEntity } from "./EnemyEntity";
import type { PlayerEntity } from "../PlayerEntity";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import type { Attacker } from "../../interfaces/Attacker";
import type { BossType, EnemyType } from "../../data/EnemyData";

export class EnemySeekerCage extends EnemyEntity {
    public trappedPlayer?: PlayerEntity;
    private anchorX: number;
    private anchorY: number;

    private static readonly SELF_DAMAGE_MULT = 0.25;  // Trapped player takes ~4-5 hits to break out
    private static readonly ALLY_DAMAGE_MULT = 1.5;   // Teammates break it quickly from outside

    protected override get shouldTrackTarget(): boolean {
        return false;
    }

    constructor(scene: NeonVectorScene,
            x: number,
            y: number,
            readonly type: EnemyType | BossType,
            wave: number,
            playerCount: number) {
                
        super(scene, x, y, "seeker_cage", wave, playerCount);
        this.anchorX = x;
        this.anchorY = y;
        this.body.setImmovable(true);
        this.body.pushable = false;
    }

    public bindToPlayer(player: PlayerEntity): void {
        this.trappedPlayer = player;
        this.anchorX = player.x;
        this.anchorY = player.y;
        this.setPosition(this.anchorX, this.anchorY);
    }

    public override applyKnockback(_angle: number, _force: number): void {}

    public override onTouchPlayer(_player: PlayerEntity): void {}

    public override takeDamage(amount: number, source?: Attacker, _knockback = 0, isCrit = false): void {
        const isTrappedSelf = Boolean(source && source === this.trappedPlayer);
        const scaledAmount = amount * (isTrappedSelf ? EnemySeekerCage.SELF_DAMAGE_MULT : EnemySeekerCage.ALLY_DAMAGE_MULT);
        super.takeDamage(scaledAmount, source, 0, isCrit);
    }

    protected override updateBehavior(_delta: number): void {
        if (!this.trappedPlayer || !this.trappedPlayer.alive) {
            this.handleDeath();
            return;
        }
        this.pinPlayer();
    }

    protected override updateMovement(): void {
        this.body.setVelocity(0, 0);
        this.pinPlayer();
    }

    private pinPlayer(): void {
        if (!this.trappedPlayer?.alive) return;
        this.trappedPlayer.setPosition(this.anchorX, this.anchorY);
        this.trappedPlayer.body?.setVelocity(0, 0);
    }

    protected override draw(): void {
        const g = this.graphic;
        g.clear();

        const hpRatio = Phaser.Math.Clamp(this.currentHealth / this.stats.getStat("maxHealth"), 0, 1);

        g.lineStyle(3, this.color, 0.9);
        g.fillStyle(this.color, 0.14);
        g.fillCircle(0, 0, this.radius);
        g.strokeCircle(0, 0, this.radius);

        g.lineStyle(3, 0xffffff, 0.85);
        g.beginPath();
        g.arc(0, 0, this.radius - 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
        g.strokePath();
    }
}
