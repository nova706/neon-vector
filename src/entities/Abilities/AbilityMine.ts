import type { AbilityData } from "../../data/AbilityData";
import { AbilityBase } from "./AbilityBase";

export class AbilityMine extends AbilityBase {

    protected executeAbility(stats: AbilityData): void {
        this.attacker.scene.spawnAreaAt("mine", this.attacker.playerIndex || 0, this.attacker.x, this.attacker.y);
    }
    
}
