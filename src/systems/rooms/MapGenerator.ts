import Phaser from "phaser";
import type { PortSlot, RoomEncounterConfig, RoomLayout, RunRoomNode } from "../../interfaces/RoomInterfaces";
import { PORT_GRID_DELTA, PORT_OPPOSITES } from "./PortHelper";

interface ConnectionCandidate {
    exitPort: PortSlot;
    entryPort: PortSlot;
    pairedExit?: PortSlot;
    pairedEntry?: PortSlot;
    nextLayout: RoomLayout;
    nextX: number;
    nextY: number;
}

export class RunMapGenerator {
    public readonly nodes: RunRoomNode[] = [];
    private readonly occupiedCoords = new Set<string>();
    private readonly validLayouts: RoomLayout[];
    private readonly waveEncounters: RoomEncounterConfig[];
    private readonly bossEncounters: RoomEncounterConfig[];
    private recentBossIds: string[] = [];

    constructor(
        layouts: RoomLayout[],
        encounters: RoomEncounterConfig[],
        private readonly playerCount: number
    ) {
        // Automatically includes `split_dual_chambers` when playerCount >= 2 (via minPlayers: 2)
        this.validLayouts = layouts.filter((l) => (l.minPlayers ?? 1) <= playerCount);

        this.waveEncounters = encounters.filter((e) => !e.bossType);
        this.bossEncounters = encounters.filter((e) => Boolean(e.bossType));
    }

    /** Creates the starting room (index 0) */
    public createInitialRoom(): RunRoomNode {
        const startLayout =
            this.validLayouts.find((l) => l.id === "hub_crossroads" && !l.isSplit) ??
            this.validLayouts.find((l) => !l.isSplit) ??
            this.validLayouts[0];

        const startNode: RunRoomNode = {
            id: "room_0",
            gridX: 0,
            gridY: 0,
            layout: startLayout,
            encounter: this.pickEncounter(false),
            connections: {},
        };

        this.nodes.push(startNode);
        this.occupiedCoords.add("0,0");
        return startNode;
    }

    /** Called when the current room is cleared to generate & connect the next room */
    public generateNextRoom(): RunRoomNode {
        const prevIndex = this.nodes.length - 1;
        const prevNode = this.nodes[prevIndex];
        const nextIndex = this.nodes.length;

        // Alternate pacing: 0 = Waves, 1 = Boss, 2 = Waves, 3 = Boss...
        const isBossRoom = nextIndex % 2 === 1 && this.bossEncounters.length > 0;

        // Keep boss fights in unified arenas; allow split rooms on wave rooms in 2+ player co-op
        const baseLayouts = isBossRoom
            ? this.validLayouts.filter((l) => !l.isSplit)
            : this.validLayouts;

        // Exclude the layout we are currently leaving so back-to-back rooms never repeat
        const nonDuplicateLayouts = baseLayouts.filter((l) => l.id !== prevNode.layout.id);
        const candidateLayouts = nonDuplicateLayouts.length > 0 ? nonDuplicateLayouts : baseLayouts;

        const candidates = this.findValidConnections(prevNode, candidateLayouts);

        if (candidates.length === 0) {
            throw new Error(`RunMapGenerator boxed in at room_${prevIndex} (${prevNode.layout.id}).`);
        }

        const chosen = Phaser.Utils.Array.GetRandom(candidates);
        const encounter = this.pickEncounter(isBossRoom);

        const nextNode: RunRoomNode = {
            id: `room_${nextIndex}`,
            gridX: chosen.nextX,
            gridY: chosen.nextY,
            layout: chosen.nextLayout,
            encounter,
            connections: {},
        };

        prevNode.connections[chosen.exitPort] = {
            targetRoomIndex: nextIndex,
            targetPort: chosen.entryPort,
            pairedExitPort: chosen.pairedExit,
            pairedTargetPort: chosen.pairedEntry,
        };

        if (chosen.pairedExit && chosen.pairedEntry) {
            prevNode.connections[chosen.pairedExit] = {
                targetRoomIndex: nextIndex,
                targetPort: chosen.pairedEntry,
                pairedExitPort: chosen.exitPort,
                pairedTargetPort: chosen.entryPort,
            };
        }

        this.nodes.push(nextNode);
        this.occupiedCoords.add(`${chosen.nextX},${chosen.nextY}`);
        return nextNode;
    }

    private findValidConnections(fromNode: RunRoomNode, layoutPool: RoomLayout[]): ConnectionCandidate[] {
        const candidates: ConnectionCandidate[] = [];
        const currentLayout = fromNode.layout;

        for (const exitPort of currentLayout.ports) {
            const delta = PORT_GRID_DELTA[exitPort];
            const nextX = fromNode.gridX + delta.dx;
            const nextY = fromNode.gridY + delta.dy;
            if (this.occupiedCoords.has(`${nextX},${nextY}`)) continue;

            const requiredEntry = PORT_OPPOSITES[exitPort];

            for (const candidateLayout of layoutPool) {
                if (!candidateLayout.ports.includes(requiredEntry)) continue;

                const involvesSplit = Boolean(currentLayout.isSplit || candidateLayout.isSplit);

                if (involvesSplit) {
                    const isNorth = exitPort === "N1" || exitPort === "N2";
                    const isSouth = exitPort === "S1" || exitPort === "S2";
                    if (!isNorth && !isSouth) continue;

                    const pairA: PortSlot = isNorth ? "N1" : "S1";
                    const pairB: PortSlot = isNorth ? "N2" : "S2";
                    const targetA = PORT_OPPOSITES[pairA];
                    const targetB = PORT_OPPOSITES[pairB];

                    const bothHavePorts =
                        currentLayout.ports.includes(pairA) &&
                        currentLayout.ports.includes(pairB) &&
                        candidateLayout.ports.includes(targetA) &&
                        candidateLayout.ports.includes(targetB);

                    if (bothHavePorts && exitPort === pairA) {
                        candidates.push({
                            exitPort: pairA,
                            entryPort: targetA,
                            pairedExit: pairB,
                            pairedEntry: targetB,
                            nextLayout: candidateLayout,
                            nextX,
                            nextY,
                        });
                    }
                } else {
                    candidates.push({
                        exitPort,
                        entryPort: requiredEntry,
                        nextLayout: candidateLayout,
                        nextX,
                        nextY,
                    });
                }
            }
        }

        return candidates;
    }

    private pickEncounter(isBossRoom: boolean): RoomEncounterConfig {
        if (isBossRoom) {
            let pool = this.bossEncounters.filter((b) => !this.recentBossIds.includes(b.id));
            if (pool.length === 0) {
                this.recentBossIds = [];
                pool = this.bossEncounters;
            }
            const picked = Phaser.Utils.Array.GetRandom(pool);
            this.recentBossIds.push(picked.id);
            return picked;
        }

        return Phaser.Utils.Array.GetRandom(this.waveEncounters);
    }
}
