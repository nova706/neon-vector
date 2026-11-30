import { ROOM_WIDTH } from "../../boot/phaserConfig";
import type { ObjectiveHandler } from "../../interfaces/ObjectiveHandler";
import type { ObjectiveMechanic } from "../../interfaces/ObjectiveMechanic";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { GameSignal } from "../../utils/GameSignal";
import { getWalkablePoint, type ChamberSide } from "../rooms/RoomGeometry";

export class ObjectiveCheckpoints implements ObjectiveHandler {

    private complete: boolean = false;
    private totalCheckpoints: number = 5;
    private completedCount: number = 0;
    private activeMechanics: ObjectiveMechanic[] = [];

    completed?: () => void;
    failed?: () => void;

    constructor(private readonly scene: NeonVectorScene) {
    }

    public start(completed: () => void, failed: () => void): void {
        this.cleanup();
        this.completed = completed;
        this.failed = failed;
        this.spawnNextCheckpoint();
    }

    private spawnNextCheckpoint(): void {
        const origin = this.scene.activeRoomOrigin;
        const layout = this.scene.activeLayout;

        const side: ChamberSide = layout.isSplit
            ? (this.completedCount % 2 === 0 ? "left" : "right")
            : "all";

        const pos = getWalkablePoint(layout.walkable, origin, ROOM_WIDTH, 70, side);

        // TODO: Clean this up
        const checkpoint: ObjectiveMechanic = this.scene.spawnAreaAt("checkpoint", -1, pos.x, pos.y) as any as ObjectiveMechanic;

        checkpoint.progressChanged.subscribe((p) => this.onProgress(p));

        this.activeMechanics.push(checkpoint);
    }

    private onProgress(progress: number) {
        if (progress < 1) return;
        this.completedCount++;

        if (this.completedCount >= this.totalCheckpoints) {
            this.onComplete();
        } else {
            this.spawnNextCheckpoint();
        }
    }

    private onComplete() {
        if (!this.complete) {
            this.complete = true;
            this.completed?.();
            this.cleanup();
        }
    }

    public cleanup(): void {
        for (const mechanic of this.activeMechanics) {
            mechanic.destroy();
        }

        this.activeMechanics = [];
        this.completedCount = 0;
        this.complete = false;
        delete this.completed;
        delete this.failed;
    }
}
