import Phaser from "phaser";
import type { AbilityData } from "../../data/AbilityData";
import { AbilityBase } from "./AbilityBase";
import { HitIFrame } from "../../systems/stats/Buffs";

export class AbilityTeleport extends AbilityBase {

    protected executeAbility(stats: AbilityData): void {
        
        let dx = Math.cos(this.attacker.attackAngle);
        let dy = Math.sin(this.attacker.attackAngle);
        const length = Math.max(1, Math.hypot(dx, dy));

        this.attacker.setPosition(
            Phaser.Math.Clamp(this.attacker.x + dx / length * 145, 25, this.attacker.scene.scale.width - 25),
            Phaser.Math.Clamp(this.attacker.y + dy / length * 145, 25, this.attacker.scene.scale.height - 25)
        );

        this.attacker.stats.applyEffect(HitIFrame);
    }
    
}
