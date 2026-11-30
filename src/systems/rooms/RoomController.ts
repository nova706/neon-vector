import Phaser from "phaser";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import type { ObjectiveManager } from "../objectives/ObjectiveManager";
import type { RunRoomNode } from "../../interfaces/RoomInterfaces";
import { WAVE_DEFAULTS } from "../../data/WaveData";
import { ENEMY_CONFIG, type EnemyType } from "../../data/EnemyData";
import { devState, IS_TEST_MODE } from "../../data/DevData";
import { CHAOS_ENCOUNTERS } from "../../data/RoomEncounterData";
import type { BossBase } from "../../entities/Bosses/BossBase";

interface WaveState {
    totalBudget: number;
    remainingBudget: number;
    presetQueue?: EnemyType[];
    trickleInterval: number;
    hasBoss: boolean;
}

export class RoomController {
    public readonly worldOrigin: { x: number; y: number };
    public currentWave = 0;
    public isCleared = false;

    private wave!: WaveState;
    private activeBoss?: BossBase;
    private spawnTimer = 0;
    private waveElapsed = 0;
    private breakTimer = 0;
    private active = false;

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
        this.startNextWave();
    }

    public update(delta: number): void {
        if (!this.active || this.isCleared) return;
        if (IS_TEST_MODE && devState.pauseSpawning) return;

        this.waveElapsed += delta;
        const { aliveThreat, aliveCounts, nonBossCount } = this.measureRoomThreat();
        const playerCount = Math.max(1, this.scene.getPlayers().length);
        const aliveCap = this.getAliveThreatCap(this.scene.waveNumber, playerCount, this.wave.hasBoss);

        // 1. Unified trickle spawner (normal waves, chaos waves, and continuous boss adds)
        const hasMoreToSpawn = this.wave.hasBoss
            ? Boolean(this.activeBoss?.alive)
            : (this.wave.presetQueue ? this.wave.presetQueue.length > 0 : this.wave.remainingBudget > 0);

        if (hasMoreToSpawn && aliveThreat < aliveCap) {
            this.spawnTimer -= delta;
            if (this.spawnTimer <= 0) {
                this.spawnTimer = this.wave.trickleInterval;
                this.spawnNextEnemy(aliveCounts);
            }
        }

        // 2. Boss wave stays active until the boss is dead and remaining adds are cleared
        if (this.wave.hasBoss) {
            if (!this.activeBoss?.alive && nonBossCount === 0 && !this.objectiveManager.isActive) {
                this.completeRoom();
            }
            return;
        }

        // 3. Wave progression: early-advance at 80% cleared on intermediate waves; 100% clear on final wave
        const isFinalWave = this.currentWave >= this.totalWaves;
        const unspawnedThreat = this.wave.presetQueue
            ? this.wave.presetQueue.reduce((sum, t) => sum + (ENEMY_CONFIG[t].spawn?.threat ?? 1), 0)
            : this.wave.remainingBudget;
        const remainingWaveThreat = unspawnedThreat + aliveThreat;

        if (!isFinalWave) {
            const thresholdMet = remainingWaveThreat <= this.wave.totalBudget * WAVE_DEFAULTS.waveAdvanceClearRatio;
            const stalledOut = this.waveElapsed >= WAVE_DEFAULTS.maxWaveStallTime && aliveThreat < aliveCap;

            if (thresholdMet || stalledOut) {
                this.breakTimer += delta;
                if (this.breakTimer >= WAVE_DEFAULTS.interWaveBreak) {
                    this.scene.onWaveCleared();
                    this.startNextWave();
                }
            }
        } else if (remainingWaveThreat <= 0 && nonBossCount === 0 && !this.objectiveManager.isActive) {
            this.completeRoom();
        }
    }

    private spawnNextEnemy(aliveCounts: Map<EnemyType, number>): void {
        if (this.wave.presetQueue) {
            const next = this.wave.presetQueue.shift();
            if (next) this.scene.spawnEnemy(next);
            return;
        }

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

    private measureRoomThreat(): { aliveThreat: number; aliveCounts: Map<EnemyType, number>; nonBossCount: number } {
        let aliveThreat = 0;
        let nonBossCount = 0;
        const aliveCounts = new Map<EnemyType, number>();

        for (const enemy of this.scene.getEnemies()) {
            if (!enemy.alive || enemy.isBoss || enemy.type === "seeker_cage") continue;

            const type = enemy.type as EnemyType;
            nonBossCount++;
            aliveThreat += ENEMY_CONFIG[type]?.spawn?.threat ?? 1;
            aliveCounts.set(type, (aliveCounts.get(type) ?? 0) + 1);
        }

        return { aliveThreat, aliveCounts, nonBossCount };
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

        if (roomWave % WAVE_DEFAULTS.chaosWaveInterval === 0 && enc.chaosPresets?.length) {
            const preset = CHAOS_ENCOUNTERS[Phaser.Utils.Array.GetRandom(enc.chaosPresets)];
            const totalBudget = preset.enemies.reduce((sum, t) => sum + (ENEMY_CONFIG[t].spawn?.threat ?? 1), 0);
            return {
                totalBudget,
                remainingBudget: totalBudget,
                presetQueue: [...preset.enemies],
                trickleInterval: preset.spawnInterval ?? WAVE_DEFAULTS.chaosTrickleInterval,
                hasBoss: false,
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

        const t = this.getRunProgress(globalWave);
        const chance = Phaser.Math.Linear(WAVE_DEFAULTS.baseObjectiveChance, WAVE_DEFAULTS.endObjectiveChance, t);

        if (Math.random() < chance) {
            const pool = this.node.encounter.objectivePool ?? WAVE_DEFAULTS.objectivePool;
            this.objectiveManager.beginObjective(Phaser.Utils.Array.GetRandom(pool));
        }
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
        this.scene.onWaveCleared();
        this.scene.onRoomCleared();

        // Destroy all cages when the room is cleared
        this.scene.getEnemies()
            .filter(enemy => enemy.alive && enemy.type === "seeker_cage")
            .forEach(enemy => enemy.destroy());
    }
}
