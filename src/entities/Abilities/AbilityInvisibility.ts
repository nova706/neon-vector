import type { AbilityData } from "../../data/AbilityData";
import { Invisibility } from "../../systems/stats/Buffs";
import { AbilityBase } from "./AbilityBase";

export class AbilityInvisibility extends AbilityBase {

    protected executeAbility(stats: AbilityData): void {
        if (stats.duration) {
            this.attacker.stats.applyEffect(Invisibility(stats.duration));
        }
    }
    
}
