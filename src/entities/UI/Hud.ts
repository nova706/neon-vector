import Phaser from "phaser";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { ObjectiveTimerBar } from "./ObjectiveTimerBar";
import { PlayerHudRow } from "./PlayerHudRow";
import { getRenderScale, ROOM_HEIGHT, ROOM_WIDTH } from "../../boot/phaserConfig";
import { BossHealthBar } from "./BossHealthBar";
import type { BossBase } from "../Bosses/BossBase";

export type HudAnchor =

    | "top-left" | "top-center" | "top-right"
    | "center-left" | "center" | "center-right"
    | "bottom-left" | "bottom-center" | "bottom-right";

export interface HudSlotOptions {
    anchor: HudAnchor;
    offsetX?: number;
    offsetY?: number;
    getWidth?: () => number;
    getHeight?: () => number;
}

interface HudSlot {
    object: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;
    options: Required<HudSlotOptions>;
}

export class Hud extends Phaser.GameObjects.Container {
    public readonly scene: NeonVectorScene;
    private readonly screenPadding = 18;
    private slots: HudSlot[] = [];

    private waveText: Phaser.GameObjects.Text;
    private objectiveBar: ObjectiveTimerBar;
    private bossHealthBar: BossHealthBar;
    private playerRow: PlayerHudRow;
    private toastText: Phaser.GameObjects.Text;
    private toastTimer = 0;
    private activeBoss?: BossBase;

    constructor(scene: NeonVectorScene) {
        super(scene, 0, 0);
        this.scene = scene;
        this.setScrollFactor(0);
        this.setDepth(100);

        const renderScale = getRenderScale();
        this.setPosition(
            (scene.scale.width - ROOM_WIDTH) * 0.5,
            (scene.scale.height - ROOM_HEIGHT) * 0.5
        );

        // Top-Center: Wave & Enemy Counter
        this.waveText = scene.add.text(0, 0, "", {
            color: "#eaf2ff",
            fontFamily: "monospace",
            fontSize: "14px",
            fontStyle: "bold",
            stroke: "#080916",
            strokeThickness: 3,
            resolution: renderScale,
        }).setOrigin(0.5, 0);

        this.addWidget(this.waveText, {
            anchor: "top-center",
            getWidth: () => 0,
            getHeight: () => this.waveText.height,
        });

        // Top-Center (Below Wave Text): Objective Timer Bar
        this.objectiveBar = new ObjectiveTimerBar(scene, renderScale);
        this.addWidget(this.objectiveBar, {
            anchor: "top-center",
            offsetY: 42,
            getWidth: () => this.objectiveBar.barWidth,
            getHeight: () => this.objectiveBar.barHeight,
        });

        // Top-Center instead of Objective Timer Bar when there is a boss
        this.bossHealthBar = new BossHealthBar(scene, renderScale);
        this.addWidget(this.bossHealthBar, {
            anchor: "top-center",
            offsetY: 42,
            getWidth: () => this.bossHealthBar.barWidth,
            getHeight: () => this.bossHealthBar.barHeight,
        });

        // Bottom-Center: Up to 4 Player Cards (Left to Right)
        this.playerRow = new PlayerHudRow(scene, renderScale);
        this.addWidget(this.playerRow, {
            anchor: "bottom-center",
            getWidth: () => this.playerRow.totalWidth,
            getHeight: () => this.playerRow.totalHeight,
        });

        this.toastText = scene.add.text(0, 0, "", {
            color: "#edf2ff",
            fontFamily: "monospace",
            fontSize: "12px",
            backgroundColor: "#11152b",
            padding: { x: 14, y: 9 },
            resolution: renderScale,
        }).setOrigin(0.5, 0).setAlpha(0);
        this.addWidget(this.toastText, {
            anchor: "top-center",
            offsetY: 78,
            getWidth: () => 0,
            getHeight: () => this.toastText.height,
        });

        scene.events.on("wave-started", this.onWaveStarted, this);
        scene.events.on("objective-started", this.onObjectiveStarted, this);
        scene.events.on("objective-completed", this.onObjectiveCompleted, this);
        scene.events.on("boss-spawned", this.onBossSpawned, this);
        this.scene.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
        this.layout();
    }

    public addWidget(
        object: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform,
        options: HudSlotOptions
    ): void {
        const resolved: Required<HudSlotOptions> = {
            anchor: options.anchor,
            offsetX: options.offsetX ?? 0,
            offsetY: options.offsetY ?? 0,
            getWidth: options.getWidth ?? (() => ("width" in object ? (object as any).width : 0)),
            getHeight: options.getHeight ?? (() => ("height" in object ? (object as any).height : 0)),
        };

        const slot: HudSlot = { object, options: resolved };
        this.slots.push(slot);
        this.add(object);
        this.positionSlot(slot);
    }

    public layout(): void {
        for (const slot of this.slots) {
            this.positionSlot(slot);
        }
    }

    private positionSlot(slot: HudSlot): void {
        const screenW = ROOM_WIDTH;
        const screenH = ROOM_HEIGHT;
        const pad = this.screenPadding;
        const { anchor, offsetX, offsetY, getWidth, getHeight } = slot.options;

        const w = getWidth();
        const h = getHeight();

        let x = pad;
        let y = pad;

        if (anchor.endsWith("center")) {
            x = (screenW - w) * 0.5;
        } else if (anchor.endsWith("right")) {
            x = screenW - w - pad;
        }

        if (anchor.startsWith("center")) {
            y = (screenH - h) * 0.5;
        } else if (anchor.startsWith("bottom")) {
            y = screenH - h - pad;
        }

        slot.object.setPosition(x + offsetX, y + offsetY);
    }

    public update(): void {
        // Top-Center Wave Counter
        const wave = String(this.scene.waveNumber).padStart(2, "0");
        const enemyCount = this.scene.getEnemies().length;
        this.waveText.setText(`WAVE ${wave}  ·  ENEMIES ${enemyCount}`);

        // Top-Center Objective Bar or Boss Health bar
        const hasLivingBoss = Boolean(this.activeBoss?.alive);
        this.bossHealthBar.setVisible(hasLivingBoss);

        if (hasLivingBoss && this.activeBoss) {
            this.bossHealthBar.render(this.activeBoss);

            // Dock ObjectiveTimerBar directly beneath BossHealthBar during mechanic phases
            const mechName = this.activeBoss.mechanicName;
            this.objectiveBar.setPosition(
                (ROOM_WIDTH - this.objectiveBar.barWidth) * 0.5,
                this.screenPadding + 57
            );
            this.objectiveBar.render(
                mechName,
                this.activeBoss.mechanicRemaining,
                this.activeBoss.mechanicProgressRatio,
                true
            );
            this.toastText.setY(this.screenPadding + (mechName ? 86 : 66));
        } else {
            const objMgr = this.scene.objectiveManager;
            this.objectiveBar.setPosition(
                (ROOM_WIDTH - this.objectiveBar.barWidth) * 0.5,
                this.screenPadding + 42
            );
            this.objectiveBar.render(
                objMgr.objective,
                objMgr.objectiveTimer,
                objMgr.getProgressRatio(),
                false
            );
            this.toastText.setY(this.screenPadding + 78);
        }

        // Bottom-Center Player Cards (re-center only if player count changes)
        const playerCountChanged = this.playerRow.render(this.scene.getPlayers());
        if (playerCountChanged) {
            this.layout();
        }

        this.tickToast();
    }

    public showToast(text: string): void {
        this.toastText.setText(text);
        this.toastText.setAlpha(1);
        this.toastTimer = 1.8;
        this.layout();
    }

    private tickToast(): void {
        if (this.toastTimer <= 0) return;
        this.toastTimer = Math.max(0, this.toastTimer - this.scene.game.loop.delta / 1000);
        if (this.toastTimer <= 0) this.toastText.setAlpha(0);
    }

    private onWaveStarted({ globalWave }: { globalWave: number }): void {
        this.showToast(`WAVE ${String(globalWave).padStart(2, "0")} INCOMING`);
    }

    private onObjectiveStarted({ objective }: { objective: string }): void {
        this.showToast(`OBJECTIVE: ${objective.toUpperCase()}`);
    }

    private onObjectiveCompleted(): void {
        this.showToast("OBJECTIVE COMPLETE");
    }

    private onBossSpawned({ boss }: { boss: BossBase }): void {
        this.activeBoss = boss;
        this.showToast(`WARNING: ${boss.bossConfig.name}`);
    }

    private onObjectiveFailed(): void {
        this.showToast("OBJECTIVE FAILED — REINFORCEMENTS INCOMING");
    }

    private onBossMechanicFailed(): void {
        this.showToast("SHIELD HELD — CHAOS WAVE INCOMING");
    }

    private onChaosWaveTriggered(): void {
        // Optional: only show if not already covered by failure toast
    }

    public override destroy(fromScene?: boolean): void {
        this.scene.events.off("wave-started", this.onWaveStarted, this);
        this.scene.events.off("objective-started", this.onObjectiveStarted, this);
        this.scene.events.off("objective-completed", this.onObjectiveCompleted, this);
        this.scene.events.off("boss-spawned", this.onBossSpawned, this);
        this.scene.events.on("objective-failed", this.onObjectiveFailed, this);
        this.scene.events.on("boss-mechanic-failed", this.onBossMechanicFailed, this);
        this.scene.events.on("chaos-wave-triggered", this.onChaosWaveTriggered, this);
        this.scene.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
        super.destroy(fromScene);
    }
}
