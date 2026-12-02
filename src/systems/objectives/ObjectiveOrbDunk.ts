import { ROOM_WIDTH } from "../../boot/phaserConfig";
import type { EnemyEntity } from "../../entities/Enemies/EnemyEntity";
import type { PlayerEntity } from "../../entities/PlayerEntity";
import type { AreaOrbTriggerEntity } from "../../entities/Areas/AreaOrbTriggerEntity";
import type { ObjectiveHandler } from "../../interfaces/ObjectiveHandler";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { Burdened } from "../stats/Debuffs";
import { getWalkablePoint, type ChamberSide } from "../rooms/RoomGeometry";
import type { Attacker } from "../../interfaces/Attacker";

export class ObjectiveOrbDunk implements ObjectiveHandler {
    private carrierEnemyId?: string;
    private carrierPlayer?: PlayerEntity;
    private orbArea?: AreaOrbTriggerEntity;
    private dunkArea?: AreaOrbTriggerEntity;
    private dunkTarget?: Attacker;
    private dunkRange?: number;
    private complete = false;

    completed?: () => void;
    failed?: () => void;

    private readonly onEnemyDiedBound = (enemy: EnemyEntity): void => {
        if (enemy.id !== this.carrierEnemyId) return;
        this.carrierEnemyId = undefined;
        this.spawnDroppedOrb(enemy.x, enemy.y);
    };

    private readonly onPlayerDiedBound = (player: PlayerEntity): void => {
        if (player !== this.carrierPlayer) return;
        player.stats.removeEffect("burdened");
        this.carrierPlayer = undefined;
        this.spawnDroppedOrb(player.x, player.y);
    };

    constructor(private readonly scene: NeonVectorScene) {}

    public setDunkTarget(target: Attacker, range?: number): void {
        this.dunkTarget = target;
        this.dunkRange = range;
    }

    public start(completed: () => void, failed: () => void): void {
        this.completed = completed;
        this.failed = failed;

        const origin = this.scene.activeRoomOrigin;
        const layout = this.scene.activeLayout;
        const target = this.dunkTarget;

        // Spawn the dunk area either on the map or attached to a target
        if (target) {
            this.dunkArea = this.scene.spawnAreaAt("dunk_zone", -1, target.x, target.y) as AreaOrbTriggerEntity;
            this.dunkArea.follow(target, this.dunkRange ?? target.radius + 36);
        } else {
            const dunkSide: ChamberSide = layout.isSplit ? "right" : "all";
            const dunkPos = getWalkablePoint(layout.walkable, origin, ROOM_WIDTH, 80, dunkSide);
            this.dunkArea = this.scene.spawnAreaAt("dunk_zone", -1, dunkPos.x, dunkPos.y) as AreaOrbTriggerEntity;
        }

        this.dunkArea.triggered.subscribe((player) => {
            if (!player || player !== this.carrierPlayer) return;
            this.onOrbDunked(player);
        });

        // Spawn the orb-carrying enemy (gets "carrying" visual ring automatically!)
        const carrierSide: ChamberSide = layout.isSplit ? "left" : "all";
        const carrierPos = getWalkablePoint(layout.walkable, origin, ROOM_WIDTH, 60, carrierSide);
        const carrier = this.scene.spawnEnemyAt("ranger", carrierPos.x, carrierPos.y);
        carrier.stats.applyEffect(Burdened({ speedMultiplier: 0.92 }));
        this.carrierEnemyId = carrier.id;

        this.scene.events.on("enemy-died", this.onEnemyDiedBound);
        this.scene.events.on("player-died", this.onPlayerDiedBound);
    }

    private spawnDroppedOrb(x: number, y: number): void {
        this.orbArea?.destroy();
        this.scene.effectsManager.addExpandingRing(x, y, 65, 0xb967ff, 0.35);

        this.orbArea = this.scene.spawnAreaAt("orb_pickup", -1, x, y) as AreaOrbTriggerEntity;
        this.orbArea.triggered.subscribe((player) => {
            if (!player || this.carrierPlayer) return;
            this.onOrbPickedUp(player);
        });
    }

    private onOrbPickedUp(player: PlayerEntity): void {
        this.orbArea?.destroy();
        this.orbArea = undefined;

        this.carrierPlayer = player;
        player.stats.applyEffect(Burdened({ speedMultiplier: 0.8 }));
        this.scene.effectsManager.addExpandingRing(player.x, player.y, 45, 0xb967ff, 0.25);
    }

    private onOrbDunked(player: PlayerEntity): void {
        if (this.complete) return;
        this.complete = true;

        player.stats.removeEffect("burdened");
        this.carrierPlayer = undefined;
        this.scene.effectsManager.addExpandingRing(player.x, player.y, 110, 0xb967ff, 0.45);
        this.scene.effectsManager.emitParticles(player.x, player.y, 0xb967ff, 24);
        this.scene.damageEnemiesNear(player.x, player.y, 110, 1, 400, player);

        this.completed?.();
        this.cleanup();
    }

    public cleanup(): void {
        this.scene.events.off("enemy-died", this.onEnemyDiedBound);
        this.scene.events.off("player-died", this.onPlayerDiedBound);

        if (this.carrierPlayer) {
            this.carrierPlayer.stats.removeEffect("burdened");
            this.carrierPlayer = undefined;
        }

        this.carrierEnemyId = undefined;
        this.orbArea?.destroy();
        this.orbArea = undefined;
        this.dunkArea?.destroy();
        this.dunkArea = undefined;
        this.dunkTarget = undefined;
        this.dunkRange = undefined;
        this.complete = false;
        delete this.completed;
        delete this.failed;
    }
}
