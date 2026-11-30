import type { AbilityData } from "../../data/AbilityData";
import { AbilityBase } from "./AbilityBase";

export class AbilityBarrier extends AbilityBase {

    protected executeAbility(stats: AbilityData): void {
        this.attacker.scene.spawnAreaAt("barrier", this.attacker.playerIndex || 0, this.attacker.x, this.attacker.y);
    }

}
