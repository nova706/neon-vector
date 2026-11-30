import Phaser from "phaser";

export type SignalListener<T> = (value: T) => void;

export interface SubscribeOptions {
    immediate?: boolean;
    signal?: AbortSignal;
    /** Automatically unsubscribes when this Phaser GameObject is destroyed */
    untilDestroyed?: Phaser.GameObjects.GameObject;
}

export interface ReadOnlySignal<T> {
    readonly value: T;
    subscribe(listener: SignalListener<T>, options?: SubscribeOptions): () => void;
}

export class GameSignal<T> implements ReadOnlySignal<T> {
    private _value: T;
    private listeners = new Set<SignalListener<T>>();

    constructor(initialValue: T) {
        this._value = initialValue;
    }

    public get value(): T {
        return this._value;
    }

    public emit(nextValue: T): void {
        this._value = nextValue;
        for (const listener of this.listeners) {
            listener(nextValue);
        }
    }

    public subscribe(listener: SignalListener<T>, options?: SubscribeOptions): () => void {
        if (options?.signal?.aborted) return () => {};

        this.listeners.add(listener);

        if (options?.immediate) {
            listener(this._value);
        }

        const unsubscribe = () => this.listeners.delete(listener);

        // 1. Native AbortSignal support (for non-Phaser classes like ObjectiveHandler)
        options?.signal?.addEventListener("abort", unsubscribe, { once: true });

        // 2. Phaser GameObject lifecycle support (for HUD, Entities, Scenes)
        options?.untilDestroyed?.once(Phaser.GameObjects.Events.DESTROY, unsubscribe);

        return unsubscribe;
    }

    public dispose(): void {
        this.listeners.clear();
    }
}
