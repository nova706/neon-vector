import Phaser from "phaser";
import type { BossEncounterConfig, BossPhaseConfig } from "../../data/BossData";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { EnemyEntity } from "../Enemies/EnemyEntity";
import { Immune } from "../../systems/stats/Buffs";
import type { Attacker } from "../../interfaces/Attacker";
import { ObjectiveFactory } from "../../systems/objectives/ObjectiveFactory";
import type { ObjectiveHandler } from "../../interfaces/ObjectiveHandler";
import { Staggered } from "../../systems/stats/Debuffs";
import { ObjectiveOrbDunk } from "../../systems/objectives/ObjectiveOrbDunk";

export abstract class BossBase extends EnemyEntity {
    public readonly bossConfig: BossEncounterConfig;

    protected readonly telegraphGraphics: Phaser.GameObjects.Graphics;

    private readonly orderedPhases: BossPhaseConfig[];
    private triggeredThresholds = new Set<number>();
    private activeHandler?: ObjectiveHandler;
    private mechanicTimer = 0;
    private activeMechanicName: string | null = null;
    private mechanicMaxTime = 0;
    private pulseTime = 0;

    get isImmune(): boolean {
        return this.stats.hasEffect("immune");
    }

    get isStaggered(): boolean {
        return this.stats.hasEffect("staggered");
    }

    get isCombat(): boolean {
        return !this.isStaggered && !this.isImmune;
    }

    public get mechanicName(): string | null {
        return this.activeHandler ? this.activeMechanicName : null;
    }

    public get mechanicRemaining(): number {
        return this.mechanicTimer;
    }

    public get mechanicProgressRatio(): number {
        if (!this.activeHandler || this.mechanicMaxTime <= 0) return 0;
        return Phaser.Math.Clamp(this.mechanicTimer / this.mechanicMaxTime, 0, 1);
    }

    constructor(
        scene: NeonVectorScene,
        x: number,
        y: number,
        config: BossEncounterConfig,
        wave: number,
        playerCount: number
    ) {
        super(scene, x, y, config.id, wave, playerCount);

        this.bossConfig = config;
        this.orderedPhases = [...config.phases].sort((a, b) => b.hpThreshold - a.hpThreshold);
        this.attackCooldown = 1.8;
        this.body.setImmovable(true);
        this.body.pushable = false;

        this.telegraphGraphics = scene.add.graphics().setDepth(5);
    }

    public override update(delta: number): void {
        if (!this.alive) return;

        this.pulseTime += delta;

        if (this.activeHandler && this.mechanicTimer > 0) {
            this.mechanicTimer = Math.max(0, this.mechanicTimer - delta);
            if (this.mechanicTimer <= 0) {
                this.onMechanicFailed();
            }
        }

        super.update(delta);
    }

    // no boss knockback
    override applyKnockback(angle: number, force: number): void {
        return;
    }

    protected override canAct(): boolean {
        if (!super.canAct() || this.isImmune || this.isStaggered) {
            this.telegraphGraphics.clear();
            return false;
        }
        return true;
    }

    public override takeDamage(amount: number, source?: Attacker, knockback = 0, isCrit = false): void {
        if (this.isImmune) {
            this.scene.effectsManager.addDamageNumber(this.x, this.y - this.radius, 0, false);
            return;
        }

        const maxHealth = this.stats.getStat("maxHealth");
        let finalDamage = amount;

        // Clamp incoming damage so a single hit stops cleanly at the next untriggered phase gate
        const nextPhase = this.orderedPhases.find((p) => !this.triggeredThresholds.has(p.hpThreshold));
        if (nextPhase) {
            const gateHealth = Math.ceil(maxHealth * nextPhase.hpThreshold);
            const takenMult = Math.max(0.0001, this.stats.getStat("damageTakenMultiplier") || 1);
            const maxAllowedDamage = Math.max(0, (this.currentHealth - gateHealth) / takenMult);
            finalDamage = Math.min(finalDamage, maxAllowedDamage);
        }

        if (finalDamage > 0) {
            super.takeDamage(finalDamage, source, knockback, isCrit);
        }

        if (this.alive) {
            this.checkPhaseTransitions();
        }
    }

    private checkPhaseTransitions(): void {
        const maxHealth = this.stats.getStat("maxHealth");
        const hpRatio = this.currentHealth / maxHealth;

        for (const phase of this.orderedPhases) {
            if (this.triggeredThresholds.has(phase.hpThreshold)) continue;
            const gateHealth = Math.ceil(maxHealth * phase.hpThreshold);
            if (hpRatio <= phase.hpThreshold || this.currentHealth <= gateHealth) {
                this.triggeredThresholds.add(phase.hpThreshold);
                this.enterMechanicPhase(phase);
                break;
            }
        }
    }

    protected enterMechanicPhase(phase: BossPhaseConfig): void {
        this.stats.removeEffect("staggered");
        this.stats.applyEffect(Immune);
        this.telegraphGraphics.clear();
        this.body.setVelocity(0, 0);
        this.resetState();

        this.activeHandler?.cleanup();
        this.activeHandler = ObjectiveFactory.create(this.scene, phase.mechanic);

        if (this.activeHandler instanceof ObjectiveOrbDunk) {
            this.activeHandler.setDunkTarget(this, this.radius + 46);
        }

        this.activeMechanicName = phase.mechanic;
        this.mechanicMaxTime = this.scene.objectiveManager.objectiveMaxTime;
        this.mechanicTimer = this.mechanicMaxTime;
        this.activeHandler.start(
            () => this.onMechanicCompleted(),
            () => this.onMechanicFailed()
        );

        this.scene.events.emit("boss-mechanic-started", {
            boss: this,
            phase,
            duration: this.mechanicTimer,
        });
    }

    public onMechanicCompleted(): void {
        this.activeHandler?.cleanup();
        this.activeHandler = undefined;
        this.activeMechanicName = null;
        this.mechanicTimer = 0;

        this.stats.removeEffect("immune");
        this.stats.applyEffect(Staggered(this.bossConfig.staggerTime));

        this.scene.effectsManager.addExpandingRing(this.x, this.y, 170, this.color, 0.4);
        this.scene.events.emit("boss-shield-broken", { boss: this });
    }

    public onMechanicFailed(): void {
        this.activeHandler?.cleanup();
        this.activeHandler = undefined;
        this.activeMechanicName = null;
        this.mechanicTimer = 0;

        this.stats.removeEffect("immune");
        this.scene.effectsManager.addExpandingRing(this.x, this.y, 170, 0xff426b, 0.4);
        this.scene.events.emit("boss-mechanic-failed", { boss: this });
    }

    protected abstract resetState(): void;

    protected override draw(): void {
        const g = this.graphic;
        g.clear();

        if (this.isImmune) {
            g.lineStyle(2.5, 0xffffff, 0.7);
            g.strokeCircle(0, 0, this.radius + 20);
        }

        // 4. Stagger indicator (pulsing broken ring around the head core)
        if (this.isStaggered) {
            const pulse = 0.55 + Math.sin(this.pulseTime * 16) * 0.35;
            g.lineStyle(2.5, 0xffc857, pulse);
            g.strokeCircle(0, 0, this.radius + 20);
        }
    }

    public override destroy(fromScene?: boolean): void {
        this.activeHandler?.cleanup();
        this.activeHandler = undefined;
        this.telegraphGraphics.destroy();
        super.destroy(fromScene);
    }
}
