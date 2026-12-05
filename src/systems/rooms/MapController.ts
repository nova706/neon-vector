// src/systems/rooms/MapController.ts
import Phaser from "phaser";
import { ROOM_HEIGHT, ROOM_WIDTH } from "../../boot/phaserConfig";
import { BOSS_ENCOUNTERS, WAVE_ENCOUNTERS } from "../../data/RoomEncounterData";
import { createRoomLayouts } from "../../data/RoomLayoutData";
import { AirlockTrigger } from "../../entities/AirlockTrigger";
import type { PlayerEntity } from "../../entities/PlayerEntity";
import type { PortSlot, Rect, RoomEncounterConfig, RoomLayout, RunRoomNode } from "../../interfaces/RoomInterfaces";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import type { ObjectiveManager } from "../objectives/ObjectiveManager";
import { getLocalPortRect } from "./PortHelper";
import { RoomController } from "./RoomController";
import { buildRoomGeometry } from "./RoomGeometry";
import { RunMapGenerator } from "./MapGenerator";

export class MapController {
    private generator!: RunMapGenerator;
    private activeRoom!: RoomController;
    private airlocks: AirlockTrigger[] = [];

    private readonly background: Phaser.GameObjects.Graphics;
    public readonly wallGroup: Phaser.Physics.Arcade.StaticGroup;

    public isTransitioning = false;
    public globalRoomNumber = 1;
    private currentRoomIndex = 0;

    constructor(
        private readonly scene: NeonVectorScene,
        private readonly objectiveManager: ObjectiveManager
    ) {
        this.background = scene.add.graphics().setDepth(-10);
        this.wallGroup = scene.physics.add.staticGroup();
    }

    public get worldOrigin(): { x: number; y: number } {
        return this.activeRoom ? this.activeRoom.worldOrigin : { x: 0, y: 0 };
    }

    public get layout(): RoomLayout {
        return this.activeRoom.node.layout;
    }

    public startRun(playerCount: number): void {
        this.clear();
        this.globalRoomNumber = 1;
        this.currentRoomIndex = 0;

        const layouts = createRoomLayouts(ROOM_WIDTH, ROOM_HEIGHT);
        const allEncounters = [...WAVE_ENCOUNTERS, ...BOSS_ENCOUNTERS];
        this.generator = new RunMapGenerator(layouts, allEncounters, playerCount);

        const startNode = this.generator.createInitialRoom();
        this.generator.generateNextRoom(); // Pre-generate Room 1 so Room 0 knows its exit port(s)
        this.enterRoom(startNode, true);
    }

    public update(delta: number): void {
        if (this.isTransitioning || !this.activeRoom) return;

        this.activeRoom.update(delta);
        this.updateAirlocks();
    }

    public onRoomCleared(): void {
        // Unlock only the exit airlock(s) spawned for this room
        for (const airlock of this.airlocks) {
            airlock.setLocked(false);
        }
    }

    public debugStartEncounter(encounter: RoomEncounterConfig): void {
        this.scene.getEnemies().forEach((e) => e.destroy());
        this.objectiveManager.completeObjective();
        this.activeRoom.node.encounter = encounter;
        this.activeRoom.startEncounter();
    }

    private enterRoom(node: RunRoomNode, snapCamera: boolean): void {
        this.activeRoom = new RoomController(this.scene, this.objectiveManager, node);
        const { x: roomX, y: roomY } = this.activeRoom.worldOrigin;

        this.drawRoomBackground(roomX, roomY, ROOM_WIDTH, ROOM_HEIGHT, node.layout);
        this.scene.physics.world.setBounds(roomX, roomY, ROOM_WIDTH, ROOM_HEIGHT);

        console.log("Room Layout: " + node.layout.id);

        if (snapCamera) {
            this.scene.cameras.main.centerOn(roomX + ROOM_WIDTH * 0.5, roomY + ROOM_HEIGHT * 0.5);
            this.spawnRoomAirlocks(node, roomX, roomY);
            this.activeRoom.startEncounter();
        } else {
            this.scene.cameras.main.pan(
                roomX + ROOM_WIDTH * 0.5,
                roomY + ROOM_HEIGHT * 0.5,
                650,
                "Cubic.easeInOut",
                true,
                (_cam, progress) => {
                    if (progress === 1) {
                        this.spawnRoomAirlocks(node, roomX, roomY);
                        this.isTransitioning = false;
                        this.activeRoom.startEncounter();
                    }
                }
            );
        }
    }

    private updateAirlocks(): void {
        const livingPlayers = this.scene.getPlayers().filter((p) => p.alive);
        if (!this.activeRoom.isCleared || livingPlayers.length === 0) return;

        const checkedPairs = new Set<PortSlot>();

        for (const airlock of this.airlocks) {
            if (airlock.isLocked || checkedPairs.has(airlock.slot)) continue;

            const conn = this.activeRoom.node.connections[airlock.slot];
            if (!conn) continue;

            if (conn.pairedExitPort) {
                const partner = this.airlocks.find((a) => a.slot === conn.pairedExitPort);
                checkedPairs.add(airlock.slot);
                if (partner) checkedPairs.add(partner.slot);

                const countA = livingPlayers.filter((p) => airlock.bounds.contains(p.x, p.y)).length;
                const countB = partner ? livingPlayers.filter((p) => partner.bounds.contains(p.x, p.y)).length : 0;
                const totalInside = countA + countB;

                const bothOccupied = livingPlayers.length >= 2 ? (countA >= 1 && countB >= 1) : totalInside === 1;
                const allPlayersInDoors = totalInside === livingPlayers.length;

                airlock.setSplitStatus(countA, livingPlayers.length, bothOccupied && allPlayersInDoors);
                partner?.setSplitStatus(countB, livingPlayers.length, bothOccupied && allPlayersInDoors);

                if (bothOccupied && allPlayersInDoors) {
                    this.transitionThroughPort(airlock.slot);
                    return;
                }
            } else {
                const insideCount = livingPlayers.filter((p) => airlock.bounds.contains(p.x, p.y)).length;
                airlock.setSingleStatus(insideCount, livingPlayers.length);

                if (insideCount === livingPlayers.length) {
                    this.transitionThroughPort(airlock.slot);
                    return;
                }
            }
        }
    }

    private transitionThroughPort(exitSlot: PortSlot): void {
        if (this.isTransitioning) return;

        const connection = this.activeRoom.node.connections[exitSlot];
        if (!connection) return;

        this.isTransitioning = true;
        this.globalRoomNumber++;

        const airlockB = connection.pairedExitPort
            ? this.airlocks.find((a) => a.slot === connection.pairedExitPort)
            : undefined;

        const groupA: PlayerEntity[] = [];
        const groupB: PlayerEntity[] = [];
        const downedPlayers: PlayerEntity[] = [];

        for (const player of this.scene.getPlayers()) {
            if (!player.alive) {
                downedPlayers.push(player);
            } else if (airlockB && airlockB.bounds.contains(player.x, player.y)) {
                groupB.push(player);
            } else {
                groupA.push(player);
            }
        }

        this.scene.clearRoomAreas();
        this.clearAirlocks();

        this.currentRoomIndex = connection.targetRoomIndex;
        const nextNode = this.generator.nodes[this.currentRoomIndex];

        // Ensure the room AFTER nextNode is generated so nextNode knows its exit port(s)
        if (this.currentRoomIndex === this.generator.nodes.length - 1) {
            this.generator.generateNextRoom();
        }

        const nextOrigin = {
            x: nextNode.gridX * this.scene.scale.width,
            y: nextNode.gridY * this.scene.scale.height,
        };

        const entryRectA = getLocalPortRect(connection.targetPort, ROOM_WIDTH, ROOM_HEIGHT);
        this.placePlayersInAirlock(groupA, nextOrigin.x, nextOrigin.y, entryRectA);

        if (connection.pairedTargetPort) {
            const entryRectB = getLocalPortRect(connection.pairedTargetPort, ROOM_WIDTH, ROOM_HEIGHT);
            if (nextNode.layout.isSplit && groupB.length === 0 && downedPlayers.length > 0) {
                const revived = downedPlayers.shift()!;
                revived.revive(0.5);
                groupB.push(revived);
            }
            this.placePlayersInAirlock(groupB, nextOrigin.x, nextOrigin.y, entryRectB);
        }

        downedPlayers.forEach((p) => p.revive(0.5));
        this.placePlayersInAirlock(downedPlayers, nextOrigin.x, nextOrigin.y, entryRectA);

        this.enterRoom(nextNode, false);
    }

    private spawnRoomAirlocks(node: RunRoomNode, roomX: number, roomY: number): void {
        this.clearAirlocks();

        for (const slot of node.layout.ports) {
            // Only render airlocks that actually connect forward to the next room
            if (!node.connections[slot]) continue;

            const localRect = getLocalPortRect(slot, ROOM_WIDTH, ROOM_HEIGHT);
            const worldRect: Rect = {
                x: roomX + localRect.x,
                y: roomY + localRect.y,
                width: localRect.width,
                height: localRect.height,
            };

            const airlock = new AirlockTrigger(this.scene, slot, worldRect);
            this.scene.add.existing(airlock);
            this.airlocks.push(airlock);
        }
    }

    private placePlayersInAirlock(players: PlayerEntity[], roomX: number, roomY: number, localRect: Rect): void {
        players.forEach((player, idx) => {
            player.body?.setVelocity(0, 0);
            const spreadX = (idx - (players.length - 1) * 0.5) * 24;
            player.setPosition(
                roomX + localRect.x + localRect.width * 0.5 + spreadX,
                roomY + localRect.y + localRect.height * 0.5
            );
        });
    }

    private drawRoomBackground(roomX: number, roomY: number, width: number, height: number, layout: RoomLayout): void {
        const { perimeterEdges, wallRects } = buildRoomGeometry(layout.walkable, width, height);

        this.background.fillGradientStyle(0x13162d, 0x13162d, 0x070916, 0x070916, 1);
        this.background.fillRect(roomX, roomY, width, height);
        this.background.lineStyle(1, 0x52678f, 0.12);
        for (let x = 20; x < width; x += 42) this.background.lineBetween(roomX + x, roomY, roomX + x, roomY + height);
        for (let y = 20; y < height; y += 42) this.background.lineBetween(roomX, roomY + y, roomX + width, roomY + y);
        this.wallGroup.clear(true, true);
        this.background.fillStyle(0x070916, 1);
        for (const { x, y, width: w, height: h } of wallRects) {
            if (w <= 0 || h <= 0) continue;
            this.background.fillRect(roomX + x, roomY + y, w, h);
            const zone = this.scene.add.zone(roomX + x + w * 0.5, roomY + y + h * 0.5, w, h);
            this.scene.physics.add.existing(zone, true);
            this.wallGroup.add(zone);
        }
        this.background.lineStyle(2.5, 0x55f6ff, 0.75);
        for (const { x1, y1, x2, y2 } of perimeterEdges) {
            this.background.lineBetween(roomX + x1, roomY + y1, roomX + x2, roomY + y2);
        }
    }

    private clearAirlocks(): void {
        this.airlocks.forEach((a) => a.destroy());
        this.airlocks = [];
    }

    public clear(): void {
        this.clearAirlocks();
        this.wallGroup.clear(true, true);
        this.background.clear();
        this.isTransitioning = false;
    }

    public destroy(): void {
        this.clear();
        this.background.destroy();
    }
}
