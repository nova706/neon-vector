import type { AbilityData } from "../../data/AbilityData";
import { AbilityBase } from "./AbilityBase";

export class AbilityShockwave extends AbilityBase {

    protected executeAbility(stats: AbilityData): void {
        this.attacker.scene.damageEnemiesNear(this.attacker.x, this.attacker.y, stats.range || 0, stats.damage || 0, stats.knockback || 0, this.attacker);
        this.attacker.scene.effectsManager.addExpandingRing(this.attacker.x, this.attacker.y, stats.range || 0, this.attacker.color, 0.42);
    }

}
