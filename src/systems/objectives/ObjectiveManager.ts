import Phaser from "phaser";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import type { ObjectiveType } from "../../types";
import { ROOM_HEIGHT, ROOM_WIDTH } from "../../boot/phaserConfig";
import { ObjectiveFactory } from "./ObjectiveFactory";
import type { ObjectiveHandler } from "../../interfaces/ObjectiveHandler";

export class ObjectiveManager {
    private scene: NeonVectorScene;
    private activeHandler?: ObjectiveHandler;

    objective: string | null = null;
    objectiveTimer: number = 0;
    objectiveMaxTime: number = 30;

    get isActive(): boolean { return this.objective !== null; }

    constructor(scene: NeonVectorScene) {
        this.scene = scene;
    }

    public getProgressRatio(): number {
        if (!this.objective || this.objectiveMaxTime <= 0) return 0;
        return Phaser.Math.Clamp(this.objectiveTimer / this.objectiveMaxTime, 0, 1);
    }

    public update(delta: number) {
        if (this.objective) {
            this.objectiveTimer = Math.max(0, this.objectiveTimer - delta);

            if (this.objectiveTimer <= 0) {
                this.failObjective();
            }
        }
    }

    public beginObjective(objectiveType: ObjectiveType): void {
        this.objective = objectiveType;
        this.objectiveTimer = this.objectiveMaxTime;
        this.scene.events.emit("objective-started", { objective: this.objective });

        this.activeHandler = ObjectiveFactory.create(this.scene, objectiveType);

        this.activeHandler.start(() => {
            this.completeObjective();
        }, () => {
            this.failObjective();
        });
    }

    public completeObjective(): void {
        if (!this.isActive) return;

        this.clearObjective();
        this.scene.events.emit("objective-completed", {});
    }

    private failObjective() {
        this.clearObjective();
        this.scene.events.emit("objective-failed", {});
        this.scene.spawnAreaAt("blackhole", -1, ROOM_WIDTH / 2, ROOM_HEIGHT / 2, true);
    }

    private clearObjective() {
        this.objective = null;
        this.objectiveTimer = 0;
        this.activeHandler?.cleanup();
    }

    public destroy(): void {
        this.clearObjective();
    }
}
