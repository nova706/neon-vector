export interface ObjectiveHandler {
    start(completed: () => void, failed: () => void): void;
    cleanup(): void;
}
