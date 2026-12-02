import Phaser from "phaser";
import type { BossBase } from "../Bosses/BossBase";

export class BossHealthBar extends Phaser.GameObjects.Container {
    private graphics: Phaser.GameObjects.Graphics;
    private label: Phaser.GameObjects.Text;
    public readonly barWidth = 360;
    public readonly barHeight = 12;

    constructor(scene: Phaser.Scene, renderScale: number) {
        super(scene, 0, 0);

        this.label = scene.add.text(this.barWidth * 0.5, -19, "", {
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

    public render(boss?: BossBase): void {
        this.setVisible(boss?.alive === true);
        this.graphics.clear();

        if (!boss?.alive) return;

        const health = Math.max(0, boss.currentHealth);
        const maxHealth = Math.max(1, boss.stats.getStat("maxHealth"));
        const ratio = Phaser.Math.Clamp(health / maxHealth, 0, 1);
        const fillWidth = this.barWidth * ratio;

        const bossName = boss.bossConfig.name.toUpperCase();
        const isImmune = boss.isImmune;
        const isStaggered = boss.isStaggered;

        // Determine bar colors & label status based on state
        let fillColor = boss.color;
        let borderColor = boss.color;
        let labelColor = "#eaf2ff";
        let statusSuffix = `${Math.ceil(health)} / ${Math.ceil(maxHealth)}`;

        if (isImmune) {
            fillColor = 0x5c6784;
            borderColor = 0xffffff;
            labelColor = "#b8c7e0";
            statusSuffix = `SHIELDED  ·  ${Math.ceil(health)}`;
        } else if (isStaggered) {
            fillColor = 0xffd166;
            borderColor = 0xffd166;
            labelColor = "#ffd166";
            statusSuffix = `STAGGERED (1.25x)  ·  ${Math.ceil(health)}`;
        } else if (ratio <= 0.25) {
            fillColor = 0xff2a6d;
            borderColor = 0xff2a6d;
            labelColor = "#ff2a6d";
        }

        // 1. Header text above bar
        this.label.setText(`${bossName}  ·  ${statusSuffix}`);
        this.label.setColor(labelColor);

        // 2. Dark background track
        this.graphics.fillStyle(0x0b0e17, 0.9);
        this.graphics.fillRect(0, 0, this.barWidth, this.barHeight);

        // 3. Health fill
        if (fillWidth > 0) {
            this.graphics.fillStyle(fillColor, isImmune ? 0.65 : 1);
            this.graphics.fillRect(0, 0, fillWidth, this.barHeight);
        }

        // 4. Immune diagonal hazard stripes over the health bar
        if (isImmune) {
            this.graphics.lineStyle(1.5, 0xffffff, 0.28);
            const spacing = 12;
            for (let x = -this.barHeight; x < this.barWidth; x += spacing) {
                const startX = Math.max(0, x);
                const startY = x < 0 ? -x : 0;
                const endX = Math.min(this.barWidth, x + this.barHeight);
                const endY = startY + (endX - startX);
                this.graphics.lineBetween(startX, startY, endX, endY);
            }
        }

        // 5. Phase threshold notches (e.g., 66% and 33%)
        for (const phase of boss.bossConfig.phases) {
            const notchX = Math.round(this.barWidth * phase.hpThreshold);
            const isTriggered = ratio <= phase.hpThreshold;

            // Dark cut-out line so the notch is readable over bright fills
            this.graphics.lineStyle(3, 0x080916, 0.95);
            this.graphics.lineBetween(notchX, -1, notchX, this.barHeight + 1);

            // Crisp tick marker (dimmed once passed, bright if still upcoming)
            this.graphics.lineStyle(1.5, isTriggered ? 0x5c6784 : 0xffffff, isTriggered ? 0.6 : 0.95);
            this.graphics.lineBetween(notchX, -2, notchX, this.barHeight + 2);
        }

        // 6. Outer neon border (extra crisp white lock frame when immune)
        this.graphics.lineStyle(isImmune ? 2 : 1.5, borderColor, 0.95);
        this.graphics.strokeRect(0, 0, this.barWidth, this.barHeight);
    }
}
