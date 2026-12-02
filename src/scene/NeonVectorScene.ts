import Phaser from "phaser";
import { PLAYER_COLORS } from "../data/WeaponData";
import { AreaEntity } from "../entities/Areas/AreaEntity";
import { EnemyEntity } from "../entities/Enemies/EnemyEntity";
import { PlayerEntity } from "../entities/PlayerEntity";
import { type ObjectiveType, type PlayerLoadout } from "../types";
import { ObjectiveManager } from "../systems/objectives/ObjectiveManager";
import { Hud } from "../entities/UI/Hud";
import { InputSystem } from "../systems/InputManager";
import type { Attacker } from "../interfaces/Attacker";
import { EnemyFactory } from "../entities/Enemies/EnemyFactory";
import { EffectsManager } from "../entities/Effects/EffectsManager";
import type { RoomEncounterConfig, RoomLayout } from "../interfaces/RoomInterfaces";
import type { AreaType } from "../data/AreaData";
import { AreaFactory } from "../entities/Areas/AreaFactory";
import { clampToWalkable, getWalkableCenter, getWalkablePoint, type ChamberSide } from "../systems/rooms/RoomGeometry";
import { IS_TEST_MODE } from "../data/DevData";
import { mountDevOverlay } from "../ui/dev/DebugOverlay";
import { getRenderScale, ROOM_HEIGHT, ROOM_WIDTH } from "../boot/phaserConfig";
import type { BossBase } from "../entities/Bosses/BossBase";
import { BossFactory } from "../entities/Bosses/BossFactory";
import { MapController } from "../systems/rooms/MapController";
import type { BossType, EnemyType } from "../data/EnemyData";

export class NeonVectorScene extends Phaser.Scene {
    private playerGroup!: Phaser.GameObjects.Group;
    private enemyGroup!: Phaser.GameObjects.Group;
    private areaGroup!: Phaser.GameObjects.Group;

    private hud!: Hud;
    private started = false;
    private gameOver = false;

    private readonly pendingExplosions: Array<{ x: number; y: number; damage: number; radius: number; color: number }> = [];
    private processingExplosions = false;

    public effectsManager!: EffectsManager;
    public objectiveManager!: ObjectiveManager;
    public mapController!: MapController;
    public inputSystem: InputSystem;

    private globalWaveNumber = 1;
    private nextSplitSpawnSide: "left" | "right" = "left";

    public getPlayers(): PlayerEntity[] { return this.playerGroup.getChildren() as PlayerEntity[]; }
    public getEnemies(): EnemyEntity[] { return this.enemyGroup.getChildren() as EnemyEntity[]; }
    public getAreas(): AreaEntity[] { return this.areaGroup.getChildren() as AreaEntity[]; }

    constructor() {
        super({ key: "NeonVectorPhaserScene" });
        this.inputSystem = new InputSystem(this);
    }

    get isRunActive(): boolean {
        return this.started && !this.gameOver;
    }

    public get activeRoomOrigin(): { x: number; y: number } {
        return this.mapController ? this.mapController.worldOrigin : { x: 0, y: 0 };
    }

    public get activeLayout(): RoomLayout {
        return this.mapController.layout;
    }

    public get roomNumber(): number {
        return this.mapController ? this.mapController.globalRoomNumber : 1;
    }

    public get waveNumber(): number {
        return this.globalWaveNumber;
    }

    create(): void {
        this.inputSystem.start();

        const renderScale = getRenderScale();
        this.cameras.main.setZoom(renderScale);
        this.cameras.main.centerOn(ROOM_WIDTH * 0.5, ROOM_HEIGHT * 0.5);

        this.hud = new Hud(this);
        this.add.existing(this.hud);

        this.physics.world.setBounds(0, 0, ROOM_WIDTH, ROOM_HEIGHT);
        this.physics.world.on("worldstep", this.fixedUpdate, this);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);

        this.playerGroup = this.add.group();
        this.enemyGroup = this.add.group();
        this.areaGroup = this.add.group();

        this.effectsManager = new EffectsManager(this);
        this.objectiveManager = new ObjectiveManager(this);
        this.mapController = new MapController(this, this.objectiveManager);

        this.physics.add.collider(
            this.playerGroup,
            this.enemyGroup,
            (playerObj, enemyObj) => {
                const player = playerObj as PlayerEntity;
                const enemy = enemyObj as EnemyEntity;
                if (!player.alive || !enemy.alive) return;

                // contact damage + shove on touch
                enemy.onTouchPlayer(player);
            },
            (playerObj, enemyObj) => {
                const player = playerObj as PlayerEntity;
                const enemy = enemyObj as EnemyEntity;

                // Skip physical separation for cages (so trapped players stay centered inside)
                // and for seekers (so they don't shove the player before spawning the cage)
                if (enemy.type === "seeker_cage" || enemy.type === "seeker") {
                    if (player.alive && enemy.alive) {
                        enemy.onTouchPlayer(player);
                    }
                    return false;
                }

                return true;
            }
        );

        this.physics.add.collider(this.playerGroup, this.mapController.wallGroup);
        this.physics.add.collider(this.enemyGroup, this.mapController.wallGroup);

        this.events.on("player-died", this.onPlayerDied, this);

        if (IS_TEST_MODE) {
            const cleanupDev = mountDevOverlay(this);
            this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanupDev);
        }
    }

    startRun(loadouts: PlayerLoadout[]): void {
        this.clearRun();
        if (loadouts.length < 1 || loadouts.length > 4) {
            throw new RangeError("Neon Vector requires between one and four player loadouts.");
        }

        this.started = true;
        this.gameOver = false;
        this.globalWaveNumber = 1;

        this.mapController.startRun(loadouts.length);
        loadouts.forEach((loadout, index) => this.spawnPlayer(loadout, index, loadouts.length));
    }

    setPlayerLoadouts(loadouts: PlayerLoadout[]): void {
        if (!this.isRunActive) return;
        if (loadouts.length < 1 || loadouts.length > 4) {
            throw new RangeError("Neon Vector requires between one and four player loadouts.");
        }

        const currentPlayers = this.getPlayers();
        loadouts.forEach((loadout, index) => {
            const player = currentPlayers[index];
            if (player) {
                player.applyLoadout(loadout);
            } else {
                this.spawnPlayer(loadout, index, loadouts.length);
            }
        });

        while (this.getPlayers().length > loadouts.length) {
            const extraPlayer = this.getPlayers().pop();
            extraPlayer?.destroy();
        }
    }

    update(_time: number, deltaMilliseconds: number): void {
        if (!this.started || this.gameOver) return;
        const delta = Math.min(deltaMilliseconds / 1000, 0.05);

        // Always update HUD and visual effects even during camera pans
        this.effectsManager.update(delta);
        this.hud.update();

        if (this.mapController.isTransitioning) return;

        const livingPlayers = this.getPlayers().filter((p) => p.alive);
        const downPlayers = this.getPlayers().filter((p) => !p.alive);

        livingPlayers.forEach((player) => {
            const command = this.inputSystem.readCommand(player.playerIndex, player);
            player.setCommand(command);
            player.update(delta);
        });

        downPlayers.forEach((player) => player.updateDowned(delta, livingPlayers));

        this.getEnemies().forEach((enemy) => enemy.update(delta));
        this.getAreas().forEach((area) => area.update(delta));

        this.objectiveManager.update(delta);
        this.mapController.update(delta);
    }

    private fixedUpdate(): void {
        if (!this.started || this.gameOver || this.mapController.isTransitioning) return;

        const walkable = this.activeLayout.walkable;
        const origin = this.activeRoomOrigin;

        this.getPlayers().forEach((player) => {
            player.fixedUpdate();
            if (player.alive) clampToWalkable(player, walkable, origin);
        });
        this.getEnemies().forEach((enemy) => {
            enemy.fixedUpdate();
            if (enemy.alive) clampToWalkable(enemy, walkable, origin);
        });
    }

    public onRoomCleared(): void {
        this.mapController.onRoomCleared();
        this.events.emit("room-cleared", {
            room: this.roomNumber,
            wave: this.globalWaveNumber,
        });
    }

    public onWaveCleared(): void {
        this.globalWaveNumber++;
    }

    public clearRoomAreas(): void {
        this.areaGroup.clear(true, true);
    }

    public debugStartEncounter(encounter: RoomEncounterConfig): void {
        this.mapController.debugStartEncounter(encounter);
    }

    public debugStartObjective(objective: ObjectiveType): void {
        this.objectiveManager.completeObjective();
        this.objectiveManager.beginObjective(objective);
    }

    private spawnPlayer(loadout: PlayerLoadout, index: number, playerCount: number): PlayerEntity {
        const origin = this.activeRoomOrigin;
        const center = getWalkableCenter(this.activeLayout.walkable, origin, ROOM_WIDTH);

        const angle = -Math.PI / 2 + (Math.PI * 2 * index) / playerCount;
        const radius = playerCount > 1 ? 45 : 0;
        const copy = { ...loadout };

        const player = new PlayerEntity(
            this,
            { index, color: PLAYER_COLORS[index], loadout: copy },
            center.x + Math.cos(angle) * radius,
            center.y + Math.sin(angle) * radius,
            copy
        );
        this.playerGroup.add(player);
        return player;
    }

    public spawnEnemy(type: EnemyType): EnemyEntity {
        const origin = this.activeRoomOrigin;
        const layout = this.activeLayout;
        const livingPlayers = this.getPlayers().filter((p) => p.alive);

        let side: ChamberSide = "all";
        if (layout.isSplit) {
            side = this.nextSplitSpawnSide;
            this.nextSplitSpawnSide = this.nextSplitSpawnSide === "left" ? "right" : "left";
        }

        let bestPoint = getWalkablePoint(layout.walkable, origin, ROOM_WIDTH, 44, side);
        for (let attempt = 0; attempt < 8; attempt++) {
            const candidate = getWalkablePoint(layout.walkable, origin, ROOM_WIDTH, 44, side);
            const tooClose = livingPlayers.some(
                (p) => Phaser.Math.Distance.Between(p.x, p.y, candidate.x, candidate.y) < 180
            );
            if (!tooClose) {
                bestPoint = candidate;
                break;
            }
        }

        return this.spawnEnemyAt(type, bestPoint.x, bestPoint.y);
    }

    public spawnEnemyAt(type: EnemyType, x: number, y: number, offsetRoom: boolean = false): EnemyEntity {
        const { x: roomX, y: roomY } = this.activeRoomOrigin;
        const { x: posX, y: posY } = offsetRoom ? { x: roomX + x, y: roomY + y } : { x, y };
        const playerCount = Math.max(1, this.getPlayers().length);
        const enemy = EnemyFactory.create(this, posX, posY, type, this.globalWaveNumber, playerCount);
        this.enemyGroup.add(enemy);
        return enemy;
    }

    public spawnBoss(archetype: BossType, x?: number, y?: number): BossBase {
        const spawnX = x ?? this.activeRoomOrigin.x + ROOM_WIDTH * 0.5;
        const spawnY = y ?? this.activeRoomOrigin.y + ROOM_HEIGHT * 0.35;
        const playerCount = Math.max(1, this.getPlayers().length);
        const boss: BossBase = BossFactory.create(this, spawnX, spawnY, archetype, this.globalWaveNumber, playerCount);
        this.enemyGroup.add(boss);
        this.events.emit("boss-spawned", { boss });
        return boss;
    }

    public spawnAreaAt(type: AreaType, owner: number, x: number, y: number, offsetRoom: boolean = false): AreaEntity {
        const { x: roomX, y: roomY } = this.activeRoomOrigin;
        const { x: posX, y: posY } = offsetRoom ? { x: roomX + x, y: roomY + y } : { x, y };
        const area = AreaFactory.create(this, type, owner, posX, posY);
        area.setDepth(-1);
        this.areaGroup.add(area);
        return area;
    }

    public explodeAt(x: number, y: number, radius: number, damage: number, color: number, offsetRoom: boolean = false): void {
        const { x: roomX, y: roomY } = this.activeRoomOrigin;
        const { x: posX, y: posY } = offsetRoom ? { x: roomX + x, y: roomY + y } : { x, y };
        this.pendingExplosions.push({ x: posX, y: posY, damage, radius, color });
        if (this.processingExplosions) return;
        this.processingExplosions = true;
        try {
            while (this.pendingExplosions.length > 0) {
                const explosion = this.pendingExplosions.shift()!;
                this.effectsManager.addExpandingRing(explosion.x, explosion.y, explosion.radius, color, 0.38);
                this.effectsManager.emitParticles(explosion.x, explosion.y, color, 24);
                for (const player of this.getPlayers()) {
                    if (player.alive && Phaser.Math.Distance.Between(explosion.x, explosion.y, player.x, player.y) <= explosion.radius) {
                        player.takeDamage(explosion.damage); // TODO: Knockback?
                    }
                }
                for (const target of this.getEnemies()) {
                    if (Phaser.Math.Distance.Between(explosion.x, explosion.y, target.x, target.y) <= explosion.radius) {
                        target.takeDamage(explosion.damage, undefined, 180);
                    }
                }
            }
        } finally {
            this.processingExplosions = false;
        }
    }

    public damageEnemiesNear(x: number, y: number, radius: number, damage: number, knockback: number, source?: Attacker, offsetRoom: boolean = false): void {
        const { x: roomX, y: roomY } = this.activeRoomOrigin;
        const { x: posX, y: posY } = offsetRoom ? { x: roomX + x, y: roomY + y } : { x, y };
        this.getEnemies().forEach((enemy) => {
            const distance = Phaser.Math.Distance.Between(posX, posY, enemy.x, enemy.y);
            if (distance > radius) return;
            const amount = damage * (1 - (distance / radius) * 0.45);
            enemy.takeDamage(amount, source, knockback);
        });
    }

    private onPlayerDied(_player: PlayerEntity): void {
        if (this.getPlayers().every((candidate) => !candidate.alive)) {
            setTimeout(() => {
                this.gameOver = true;
                this.events.emit("game-over", { wave: this.globalWaveNumber, room: this.roomNumber });
            }, 2000);
        }
    }

    private clearRun(): void {
        this.playerGroup.clear(true, true);
        this.enemyGroup.clear(true, true);
        this.areaGroup.clear(true, true);
        this.mapController?.clear();
        this.started = false;
        this.gameOver = false;
    }

    private onShutdown(): void {
        this.physics.world.off("worldstep", this.fixedUpdate, this);
        this.effectsManager.destroy();
        this.objectiveManager.destroy();
        this.mapController.destroy();
        this.clearRun();
    }
}
