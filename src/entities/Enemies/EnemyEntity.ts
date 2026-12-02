import Phaser from "phaser";
import type { PlayerEntity } from "../PlayerEntity";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { BOSS_TYPES, ENEMY_CONFIG, type BossType, type EnemyAttack, type EnemyConfig, type EnemyType } from "../../data/EnemyData";
import type { Attacker } from "../../interfaces/Attacker";
import { StatComponent } from "../../systems/stats/StatComponent";
import { PlayerCountModifier, WaveModifier } from "../../systems/stats/Buffs";
import { devState, IS_TEST_MODE } from "../../data/DevData";
import { PhysicsCast } from "../../utils/PhysicsCast";

export abstract class EnemyEntity extends Phaser.GameObjects.Container implements Attacker {
    declare body: Phaser.Physics.Arcade.Body;

    readonly id: string = Phaser.Math.RND.uuid();

    readonly graphic: Phaser.GameObjects.Graphics;
    readonly scene: NeonVectorScene;
    radius: number;

    readonly stats: StatComponent;

    protected aiState: 'CHASE' | 'HOLD' | 'RETREAT' = 'CHASE';

    currentHealth: number;
    protected attackCooldown = 0;
    protected meleeCooldown = 0;
    protected maxSpeed = 360;
    alive = true;
    protected config: EnemyConfig;

    private knockbackTime = 0;

    public attackAngle = 0;
    public color: number;

    protected currentTarget?: Attacker;

    get isBoss() {
        return BOSS_TYPES.includes(this.type as any);
    }

    protected get shouldTrackTarget(): boolean {
        return true;
    }

    constructor(scene: NeonVectorScene,
        x: number,
        y: number,
        readonly type: EnemyType | BossType,
        wave: number,
        playerCount: number) {

        super(scene, x, y);
        this.scene = scene;

        this.config = ENEMY_CONFIG[type]; // TODO: this does not work because it passes in "boss"
        this.radius = this.config.radius;
        this.color = this.config.color;

        this.stats = new StatComponent({
            maxHealth: this.config.health,
            healthRegen: 0,
            healthRegenDelay: 0,
            maxOvershield: 0,
            damageTakenMultiplier: 1,
            moveSpeed: this.config.speed,
            damageMultiplier: 1.0,
            attackSpeedMultiplier: 1.0,
            superCooldownMultiplier: 0,
            abilityCooldownMultiplier: 0
        });
        this.stats.applyEffect(WaveModifier(wave));
        this.stats.applyEffect(PlayerCountModifier(playerCount));
        this.currentHealth = this.stats.getStat("maxHealth");

        this.graphic = scene.add.graphics();
        this.add(this.graphic);

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.body.setCircle(this.radius, -this.radius, -this.radius);
        this.body.setCollideWorldBounds(true);
        this.body.setBounce(0.55);
        this.body.setDamping(true);
        this.body.setDrag(90);
        this.body.setMaxVelocity(this.maxSpeed, this.maxSpeed);
    }

    update(delta: number): void {
        if (!this.alive) return;

        this.stats.update(delta, this);

        const attackSpeed = this.stats.getStat("attackSpeedMultiplier");
        this.attackCooldown = Math.max(0, this.attackCooldown - delta * attackSpeed);
        this.meleeCooldown = Math.max(0, this.meleeCooldown - delta * attackSpeed);

        if (this.canAct()) {
            if (this.shouldTrackTarget) {
                this.currentTarget = this.findNearestPlayer();
            } else if (!this.isValidTarget(this.currentTarget)) {
                this.currentTarget = undefined;
            }

            this.setAttackAngle(this.currentTarget);
            this.updateBehavior(delta);
        } else {
            this.currentTarget = undefined;
        }

        this.draw();
    }

    fixedUpdate(): void {
        if (!this.alive) return;

        if (!this.canAct()) {
            this.body.setVelocity(0, 0);
            return;
        }

        if (this.knockbackTime > 0) {
            this.knockbackTime = Math.max(0, this.knockbackTime - 1 / 60);
            if (this.knockbackTime === 0) this.body.setDamping(true);
            return;
        }

        // Guard against target dying or cloaking between update() and fixedUpdate()
        if (!this.isValidTarget(this.currentTarget)) {
            this.currentTarget = undefined;
        }

        this.updateMovement();
    }

    /** Override for timers, attack state machines, ranged shots, and telegraphs */
    protected updateBehavior(_delta: number): void { }

    /** Override for Arcade Physics velocity / steering */
    protected updateMovement(): void { }

    protected canAct(): boolean {
        return !(IS_TEST_MODE && devState.disableEnemyAI);
    }

    protected findNearestPlayer(): Attacker | undefined {
        let closest: Attacker | undefined;
        let bestDistSq = Infinity;

        for (const player of this.scene.getPlayers()) {
            if (!player.alive || player.stats.hasTag("invisible")) continue;
            const dx = player.x - this.x;
            const dy = player.y - this.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDistSq) {
                bestDistSq = distSq;
                closest = player;
            }
        }

        return closest;
    }

    protected isValidTarget(target?: Attacker): boolean {
        return Boolean(target && target.alive && !target.stats.hasTag("invisible"));
    }

    protected setAttackAngle(target?: Attacker): void {
        if (target) {
            this.attackAngle = Math.atan2(target.y - this.y, target.x - this.x);
        }
    }

    /**
     * Shared engagement-band steering for melee, ranged, and support enemies.
     * Set retreatRange = 0 for enemies that shouldn't backpedal.
     */
    protected moveTowardsPoint(
        targetX: number,
        targetY: number,
        speed: number,
        attackRange: number = this.radius,
        retreatRange: number = 0,
        buffer: number = 20
    ): void {
        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const distance = Math.hypot(dx, dy);

        // Guard against division by zero when directly on top of a target point
        if (distance < 0.001) {
            this.body.setVelocity(0, 0);
            this.aiState = 'HOLD';
            return;
        }

        // 1. State Transitions with Hysteresis
        if (retreatRange > 0 && distance < retreatRange) {
            this.aiState = 'RETREAT';
        } else if (this.aiState === 'RETREAT' && distance >= retreatRange + buffer) {
            this.aiState = 'HOLD';
        } else if (this.aiState === 'CHASE' && distance <= attackRange) {
            this.aiState = 'HOLD';
        } else if (this.aiState === 'HOLD' && distance > attackRange + buffer) {
            this.aiState = 'CHASE';
        }

        // 2. Movement Execution
        const dirX = dx / distance;
        const dirY = dy / distance;

        if (this.aiState === 'CHASE') {
            this.applyWallSlide(dirX, dirY, speed);
        } else if (this.aiState === 'RETREAT') {
            this.applyWallSlide(-dirX, -dirY, speed * 0.9);
        } else {
            // 'HOLD': Rapid coast to stop inside the sweet spot
            this.body.velocity.scale(0.8);
            if (this.body.velocity.lengthSq() < 10) {
                this.body.setVelocity(0, 0);
            }
        }
    }

    protected applyWallSlide(desiredX: number, desiredY: number, speed: number): void {
        let vx = desiredX * speed;
        let vy = desiredY * speed;

        const b = this.body.blocked;

        if ((b.left && vx < 0) || (b.right && vx > 0)) {
            vx = 0;
            const sign = Math.abs(vy) > 5 ? Math.sign(vy) : (Math.sign(this.body.velocity.y) || 1);
            vy = sign * speed;
        } else if ((b.up && vy < 0) || (b.down && vy > 0)) {
            vy = 0;
            const sign = Math.abs(vx) > 5 ? Math.sign(vx) : (Math.sign(this.body.velocity.x) || 1);
            vx = sign * speed;
        } else if (this.scene.mapController?.wallGroup) {
            const lookAhead = this.radius + 18;
            const angle = Math.atan2(desiredY, desiredX);
            const probe = PhysicsCast.raycast({
                x: this.x,
                y: this.y,
                angle,
                range: lookAhead,
                radius: this.radius,
                blockers: this.scene.mapController.wallGroup,
            });

            if (probe.hitWall) {
                // Pick left or right tangent based on current momentum so it never oscillates
                const leftX = -desiredY;
                const leftY = desiredX;
                const dot = leftX * this.body.velocity.x + leftY * this.body.velocity.y;
                const side = dot >= 0 ? 1 : -1;

                const steerX = desiredX + leftX * side;
                const steerY = desiredY + leftY * side;
                const inv = 1 / Math.hypot(steerX, steerY);
                vx = steerX * inv * speed;
                vy = steerY * inv * speed;
            }
        }

        // Smooth blend prevents 1-frame snap/jitter when entering or leaving a wall probe
        this.body.setVelocity(
            Phaser.Math.Linear(this.body.velocity.x, vx, 0.25),
            Phaser.Math.Linear(this.body.velocity.y, vy, 0.25)
        );
    }

    public onTouchPlayer(player: PlayerEntity): void {
        if (!player.alive) return;

        if (this.meleeCooldown > 0) return;

        this.resetMeleeCooldown();
        var damageAmount = this.config.meleeDamage * this.stats.getStat('damageMultiplier');

        player.takeDamage(damageAmount, this, this.config.meleeKnockback);
    }

    protected damagePlayersInRadius(
        x: number,
        y: number,
        radius: number,
        damage: number,
        knockbackForce: number = 0,
        falloff: number = 0
    ): void {
        const clampedFalloff = Phaser.Math.Clamp(falloff, 0, 1);

        for (const player of this.scene.getPlayers()) {
            if (!player.alive) continue;

            const distance = Phaser.Math.Distance.Between(x, y, player.x, player.y);
            if (distance <= radius) {
                const ratio = radius > 0 ? distance / radius : 0;
                const finalDamage = damage * (1 - ratio * clampedFalloff);
                const finalKnockback = knockbackForce * (1 - ratio * clampedFalloff);

                player.takeDamage(finalDamage, this, finalKnockback);
            }
        }
    }

    protected resetAttackCooldown(attack: EnemyAttack): void {
        this.attackCooldown = attack.cooldown;
    }

    protected resetMeleeCooldown(): void {
        this.meleeCooldown = this.config.meleeCooldown;
    }

    protected getAttackByKey(attackKey: string): EnemyAttack {
        const attack = this.config.attacks?.[attackKey];
        if (!attack) throw new Error(`Attack type ${attackKey} not found`);
        return attack;
    }

    applyKnockback(angle: number, force: number): void {
        if (force <= 0) return;
        this.knockbackTime = Math.max(this.knockbackTime, 0.22);
        this.body.setDamping(false);
        this.body.setVelocity(
            this.body.velocity.x + Math.cos(angle) * force,
            this.body.velocity.y + Math.sin(angle) * force,
        );
    }

    takeDamage(amount: number, source?: Attacker, knockback = 100, isCrit = false): void {
        if (!this.alive) return;

        if (this.stats.hasTag('invulnerable')) {
            // Optional: spawn a floating "IMMUNE" or shield spark effect here
            return;
        }

        source?.stats.removeEffect("invisibility");

        const finalDamage = amount * this.stats.getStat('damageTakenMultiplier');
        if (finalDamage <= 0) return;

        this.currentHealth = Math.max(0, this.currentHealth - finalDamage);

        if (knockback > 0) {
            const angle = source ? Phaser.Math.Angle.Between(source.x, source.y, this.x, this.y) : 0;
            this.applyKnockback(angle, knockback);
        }

        this.scene.effectsManager.emitParticles(this.x, this.y, this.color, isCrit ? 10 : 4);

        this.scene.effectsManager.addDamageNumber(
            this.x,
            this.y,
            finalDamage,
            isCrit
        );

        if (this.currentHealth <= 0) this.handleDeath();
    }

    handleDeath(): void {
        if (!this.alive) return;
        this.alive = false;
        this.onDeath();

        this.scene.events.emit("enemy-died", this);

        if (this.type === "splitter") {
            for (let i = 0; i < 2; i += 1) {
                const child = this.scene.spawnEnemyAt("chaser", this.x + (i ? 18 : -18), this.y);
                child.currentHealth = Math.ceil(child.currentHealth * 0.55);
            }
        }

        this.destroy();
    }

    protected onDeath(): void { }

    override destroy(fromScene?: boolean): void {
        this.graphic.destroy();
        super.destroy(fromScene);
    }

    protected draw(): void {
        const graphics = this.graphic;
        graphics.clear();
        graphics.lineStyle(2.5, this.color, 1);
        graphics.fillStyle(this.color, 0.16);
        graphics.fillCircle(0, 0, this.radius);
        graphics.strokeCircle(0, 0, this.radius);

        graphics.beginPath();
        graphics.moveTo(-this.radius, 0);
        graphics.lineTo(0, -this.radius * 0.7);
        graphics.lineTo(this.radius, 0);
        graphics.lineTo(0, this.radius * 0.7);
        graphics.closePath();
        graphics.strokePath();

        if (this.type === "tank") {
            graphics.lineStyle(3, 0xffffff, 0.95);
            graphics.strokeRect(-this.radius, -this.radius - 9, this.radius * 2 * this.currentHealth / this.stats.getStat('maxHealth'), 3);
        }

        if (this.stats.hasTag("carrying")) {
            graphics.lineStyle(2.5, 0xb967ff, 0.95);
            graphics.strokeCircle(0, 0, this.radius + 7);
            graphics.fillStyle(0xb967ff, 0.35);
            graphics.fillCircle(0, -this.radius - 8, 5);
        }
    }
}
