import type { ReadOnlySignal } from "../utils/GameSignal";

export interface ObjectiveMechanic {
    readonly progressChanged: ReadOnlySignal<number>; // 0..1 (instant triggers jump 0 -> 1)
    destroy(): void;
}
