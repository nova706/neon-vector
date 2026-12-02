import Phaser from "phaser";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import type { ObjectiveManager } from "../objectives/ObjectiveManager";
import type { RunRoomNode } from "../../interfaces/RoomInterfaces";
import { WAVE_DEFAULTS } from "../../data/WaveData";
import { ENEMY_CONFIG, type EnemyType } from "../../data/EnemyData";
import { devState, IS_TEST_MODE } from "../../data/DevData";
import { CHAOS_ENCOUNTERS } from "../../data/RoomEncounterData";
import type { BossBase } from "../../entities/Bosses/BossBase";
import type { EnemyEntity } from "../../entities/Enemies/EnemyEntity";

interface WaveState {
    totalBudget: number;
    remainingBudget: number;
    trickleInterval: number;
    hasBoss: boolean;
}

export class RoomController {
    public readonly worldOrigin: { x: number; y: number };
    public currentWave = 0;
    public isCleared = false;

    private wave!: WaveState;
    private activeBoss?: BossBase;
    private bonusChaosQueue: EnemyType[] = [];
    private chaosEnemies = new Set<EnemyEntity>();
    private bonusChaosTimer = 0;
    private bonusChaosInterval: number = WAVE_DEFAULTS.chaosTrickleInterval;
    private spawnTimer = 0;
    private waveElapsed = 0;
    private breakTimer = 0;
    private active = false;
    private objectiveWaves: number[] = [5];

    private readonly onPenaltyChaosWave = (): void => {
        if (!this.active || this.isCleared) return;
        this.triggerBonusChaosWave();
    };

    constructor(
        private readonly scene: NeonVectorScene,
        private readonly objectiveManager: ObjectiveManager,
        public readonly node: RunRoomNode
    ) {
        const { width, height } = scene.scale;
        this.worldOrigin = {
            x: node.gridX * width,
            y: node.gridY * height,
        };
    }

    public get totalWaves(): number {
        return this.node.encounter.waves ?? WAVE_DEFAULTS.wavesPerRoom;
    }

    public startEncounter(): void {
        this.active = true;
        this.isCleared = false;
        this.currentWave = 0;
        this.activeBoss = undefined;
        this.bonusChaosQueue = [];
        this.chaosEnemies.clear();
        this.bonusChaosTimer = 0;

        this.scene.events.off("objective-failed", this.onPenaltyChaosWave);
        this.scene.events.off("boss-mechanic-failed", this.onPenaltyChaosWave);
        this.scene.events.on("objective-failed", this.onPenaltyChaosWave);
        this.scene.events.on("boss-mechanic-failed", this.onPenaltyChaosWave);

        this.startNextWave();
    }

    public triggerBonusChaosWave(): void {
        const presetKeys = (Object.keys(CHAOS_ENCOUNTERS) as Array<keyof typeof CHAOS_ENCOUNTERS>);

        if (presetKeys.length === 0) return;

        const preset = CHAOS_ENCOUNTERS[Phaser.Utils.Array.GetRandom(presetKeys)];
        this.bonusChaosQueue.push(...preset.enemies);
        this.bonusChaosInterval = preset.spawnInterval ?? WAVE_DEFAULTS.chaosTrickleInterval;
        this.bonusChaosTimer = 0; // Spawn first bonus enemy immediately

        this.scene.events.emit("chaos-wave-triggered", { preset });
    }

    public update(delta: number): void {
        if (!this.active || this.isCleared) return;
        if (IS_TEST_MODE && devState.pauseSpawning) return;

        this.waveElapsed += delta;

        // 1. Bonus Chaos Wave: spawns independently on its own timer, ignoring aliveCap and wave state
        if (this.bonusChaosQueue.length > 0) {
            this.bonusChaosTimer -= delta;
            if (this.bonusChaosTimer <= 0) {
                this.bonusChaosTimer = this.bonusChaosInterval;
                const next = this.bonusChaosQueue.shift();
                if (next) {
                    const spawned = this.scene.spawnEnemy(next);
                    this.chaosEnemies.add(spawned);
                }
            }
        }

        const { normalAliveThreat, aliveCounts, totalAliveNonBoss } = this.measureRoomThreat();
        const playerCount = Math.max(1, this.scene.getPlayers().length);
        const aliveCap = this.getAliveThreatCap(this.scene.waveNumber, playerCount, this.wave.hasBoss);

        // 2. Normal wave / boss add spawner (unaffected by bonus chaos enemies)
        const hasMoreToSpawn = this.wave.hasBoss
            ? Boolean(this.activeBoss?.alive)
            : this.wave.remainingBudget > 0;

        if (hasMoreToSpawn && normalAliveThreat < aliveCap) {
            this.spawnTimer -= delta;
            if (this.spawnTimer <= 0) {
                this.spawnTimer = this.wave.trickleInterval;
                this.spawnNextEnemy(aliveCounts);
            }
        }

        // 3. Boss room completion: waits for boss death, objective resolution, chaos queue, and ALL alive enemies
        if (this.wave.hasBoss) {
            if (
                !this.activeBoss?.alive &&
                this.bonusChaosQueue.length === 0 &&
                totalAliveNonBoss === 0 &&
                !this.objectiveManager.isActive
            ) {
                this.completeRoom();
            }
            return;
        }

        // 4. Wave progression: does NOT wait for objectives or bonus chaos waves on intermediate waves
        const isFinalWave = this.currentWave >= this.totalWaves;
        const remainingNormalThreat = this.wave.remainingBudget + normalAliveThreat;

        if (!isFinalWave) {
            const thresholdMet = remainingNormalThreat <= this.wave.totalBudget * WAVE_DEFAULTS.waveAdvanceClearRatio;
            const stalledOut = this.waveElapsed >= WAVE_DEFAULTS.maxWaveStallTime && normalAliveThreat < aliveCap;

            if (thresholdMet || stalledOut) {
                this.breakTimer += delta;
                if (this.breakTimer >= WAVE_DEFAULTS.interWaveBreak) {
                    this.scene.onWaveCleared();
                    this.startNextWave();
                }
            }
        } else if (
            remainingNormalThreat <= 0 &&
            this.bonusChaosQueue.length === 0 &&
            totalAliveNonBoss === 0 &&
            !this.objectiveManager.isActive
        ) {
            // Room only clears once all normal waves, objectives, and any penalty chaos enemies are finished
            this.completeRoom();
        }
    }

    private spawnNextEnemy(aliveCounts: Map<EnemyType, number>): void {
        const budget = this.wave.hasBoss ? Infinity : this.wave.remainingBudget;
        const picked = this.pickWeightedEnemy(
            this.node.encounter.enemyPool,
            this.scene.waveNumber,
            budget,
            aliveCounts,
            this.wave.hasBoss
        );

        if (!picked) {
            this.wave.remainingBudget = 0;
            return;
        }

        this.scene.spawnEnemy(picked);
        if (!this.wave.hasBoss) {
            const cost = ENEMY_CONFIG[picked].spawn?.threat ?? 1;
            this.wave.remainingBudget = Math.max(0, this.wave.remainingBudget - cost);
        }
    }

    private measureRoomThreat(): {
        normalAliveThreat: number;
        aliveCounts: Map<EnemyType, number>;
        totalAliveNonBoss: number;
    } {
        let normalAliveThreat = 0;
        let totalAliveNonBoss = 0;
        const aliveCounts = new Map<EnemyType, number>();

        // Prune dead chaos enemies
        for (const chaosEnemy of this.chaosEnemies) {
            if (!chaosEnemy.alive) this.chaosEnemies.delete(chaosEnemy);
        }

        for (const enemy of this.scene.getEnemies()) {
            if (!enemy.alive || enemy.isBoss || enemy.type === "seeker_cage") continue;

            totalAliveNonBoss++;

            // Bonus chaos enemies are pure extras—don't let them count against normal wave threat/caps
            if (this.chaosEnemies.has(enemy)) continue;

            const type = enemy.type as EnemyType;
            normalAliveThreat += ENEMY_CONFIG[type]?.spawn?.threat ?? 1;
            aliveCounts.set(type, (aliveCounts.get(type) ?? 0) + 1);
        }

        return { normalAliveThreat, aliveCounts, totalAliveNonBoss };
    }

    private startNextWave(): void {
        this.currentWave += 1;
        this.waveElapsed = 0;
        this.breakTimer = 0;
        this.spawnTimer = 0;

        const globalWave = this.scene.waveNumber;
        this.wave = this.buildWave(this.currentWave, globalWave);

        this.scene.events.emit("wave-started", {
            roomWave: this.currentWave,
            totalRoomWaves: this.totalWaves,
            globalWave,
        });
    }

    private buildWave(roomWave: number, globalWave: number): WaveState {
        const enc = this.node.encounter;
        const playerCount = Math.max(1, this.scene.getPlayers().length);

        if (roomWave === this.totalWaves && enc.bossType) {
            this.activeBoss = this.scene.spawnBoss(enc.bossType);
            return {
                totalBudget: 0,
                remainingBudget: 0,
                trickleInterval: WAVE_DEFAULTS.bossTrickleInterval,
                hasBoss: true,
            };
        }

        this.maybeTriggerBonusObjective(globalWave);
        const totalBudget = this.getWaveThreatBudget(globalWave, playerCount);

        return {
            totalBudget,
            remainingBudget: totalBudget,
            trickleInterval: WAVE_DEFAULTS.trickleInterval,
            hasBoss: false,
        };
    }

    private maybeTriggerBonusObjective(globalWave: number): void {
        if (this.objectiveManager.isActive || this.node.encounter.bossType) return;

        // Trigger consistently on waves following each boss (or start)
        const cycleWave = ((globalWave - 1) % 10) + 1;
        if (!this.objectiveWaves.includes(cycleWave)) return;

        const pool = this.node.encounter.objectivePool ?? WAVE_DEFAULTS.objectivePool;
        this.objectiveManager.beginObjective(Phaser.Utils.Array.GetRandom(pool));
    }

    private getRunProgress(globalWave: number): number {
        if (WAVE_DEFAULTS.targetEndWave <= 1) return 1;
        return Phaser.Math.Clamp((globalWave - 1) / (WAVE_DEFAULTS.targetEndWave - 1), 0, 1);
    }

    private getWaveThreatBudget(globalWave: number, playerCount: number): number {
        const t = this.getRunProgress(globalWave);
        const base = Phaser.Math.Linear(WAVE_DEFAULTS.baseWaveThreat, WAVE_DEFAULTS.endWaveThreat, t);
        const coopMult = 1 + Math.max(0, playerCount - 1) * WAVE_DEFAULTS.threatPerExtraPlayer;
        return Math.round(base * coopMult);
    }

    private getAliveThreatCap(globalWave: number, playerCount: number, isBossWave: boolean): number {
        const coopMult = 1 + Math.max(0, playerCount - 1) * WAVE_DEFAULTS.threatPerExtraPlayer;
        if (isBossWave) {
            return Math.round(WAVE_DEFAULTS.bossAliveAddThreatCap * coopMult);
        }
        const t = this.getRunProgress(globalWave);
        const base = Phaser.Math.Linear(WAVE_DEFAULTS.baseAliveThreatCap, WAVE_DEFAULTS.endAliveThreatCap, t);
        return Math.round(base * coopMult);
    }

    private pickWeightedEnemy(
        pool: EnemyType[],
        globalWave: number,
        remainingBudget: number,
        aliveCounts: Map<EnemyType, number>,
        isBossWave: boolean
    ): EnemyType | null {
        const progress = this.getRunProgress(globalWave);

        const candidates = pool
            .map((type) => {
                const spawn = ENEMY_CONFIG[type].spawn;
                if (!spawn || progress < spawn.unlockProgress) return null;
                if (spawn.threat > remainingBudget) return null;

                const maxAllowed = isBossWave ? Math.min(spawn.maxAlive, WAVE_DEFAULTS.bossMaxPerRole) : spawn.maxAlive;
                if ((aliveCounts.get(type) ?? 0) >= maxAllowed) return null;
                const span = Math.max(0.001, 1 - spawn.unlockProgress);
                const localT = Phaser.Math.Clamp((progress - spawn.unlockProgress) / span, 0, 1);
                const weight = Phaser.Math.Linear(spawn.startWeight, spawn.endWeight, localT);
                return { type, weight };
            })
            .filter((c): c is { type: EnemyType; weight: number } => c !== null && c.weight > 0);

        if (candidates.length === 0) {
            const cheapest = [...pool]
                .filter((type) => {
                    const spawn = ENEMY_CONFIG[type].spawn;
                    if (!spawn) return false;
                    const maxAllowed = isBossWave ? Math.min(spawn.maxAlive, WAVE_DEFAULTS.bossMaxPerRole) : spawn.maxAlive;
                    return (aliveCounts.get(type) ?? 0) < maxAllowed;
                })
                .sort((a, b) => (ENEMY_CONFIG[a].spawn?.threat ?? 99) - (ENEMY_CONFIG[b].spawn?.threat ?? 99));
            return cheapest[0] ?? null;
        }

        const totalWeight = candidates.reduce((sum, c) => sum + c.weight, 0);
        let roll = Math.random() * totalWeight;

        for (const c of candidates) {
            roll -= c.weight;
            if (roll <= 0) return c.type;
        }

        return candidates[candidates.length - 1].type;
    }

    private completeRoom(): void {
        this.isCleared = true;
        this.chaosEnemies.clear();
        this.scene.events.off("objective-failed", this.onPenaltyChaosWave);
        this.scene.events.off("boss-mechanic-failed", this.onPenaltyChaosWave);
        this.scene.onWaveCleared();
        this.scene.onRoomCleared();

        // Destroy all cages when the room is cleared
        this.scene.getEnemies()
            .filter((enemy) => enemy.alive && enemy.type === "seeker_cage")
            .forEach((enemy) => enemy.destroy());
    }
}
