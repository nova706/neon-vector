import Phaser from "phaser";

export class ObjectiveTimerBar extends Phaser.GameObjects.Container {
    private graphics: Phaser.GameObjects.Graphics;
    private label: Phaser.GameObjects.Text;
    public readonly barWidth = 360;
    public readonly barHeight = 10;

    constructor(scene: Phaser.Scene, renderScale: number) {
        super(scene, 0, 0);

        this.label = scene.add.text(this.barWidth * 0.5, -18, "", {
            color: "#eaf2ff",
            fontFamily: "monospace",
            fontSize: "12px",
            fontStyle: "bold",
            stroke: "#080916",
            strokeThickness: 3,
            resolution: renderScale,
        }).setOrigin(0.5, 0);

        this.graphics = scene.add.graphics();
        this.add([this.graphics, this.label]);
    }

    public render(
        objectiveName: string | null,
        timer: number,
        ratio: number,
        dockedUnderBoss = false
    ): void {
        this.setVisible(objectiveName !== null);
        this.graphics.clear();

        if (!objectiveName) return;

        const isUrgent = ratio <= 0.25;
        const fillColor = isUrgent ? 0xff2a6d : 0x05d9e8;
        const height = dockedUnderBoss ? 6 : this.barHeight;
        const fillWidth = this.barWidth * Phaser.Math.Clamp(ratio, 0, 1);

        // Position label above in standalone mode, or tucked cleanly beneath when docked to BossHealthBar
        this.label.setY(dockedUnderBoss ? height + 4 : -18);
        this.label.setFontSize(dockedUnderBoss ? "11px" : "12px");
        const prefix = dockedUnderBoss ? "BREAK SHIELD · " : "";
        this.label.setText(`${prefix}${objectiveName.toUpperCase()}  ·  ${Math.ceil(timer)}s`);
        this.label.setColor(isUrgent ? "#ff2a6d" : "#9beeff");

        // Dark background track
        this.graphics.fillStyle(0x0b0e17, 0.9);
        this.graphics.fillRect(0, 0, this.barWidth, height);

        // Draining fill
        if (fillWidth > 0) {
            this.graphics.fillStyle(fillColor, 1);
            this.graphics.fillRect(0, 0, fillWidth, height);
        }

        // Crisp neon border matching BossHealthBar's 360px frame
        this.graphics.lineStyle(1.5, dockedUnderBoss ? 0xffffff : fillColor, 0.9);
        this.graphics.strokeRect(0, 0, this.barWidth, height);
    }
}
