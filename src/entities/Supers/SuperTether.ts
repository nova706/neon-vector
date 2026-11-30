import type { SuperData } from "../../data/SuperData";
import { SuperBase } from "./SuperBase";

export class SuperTether extends SuperBase {

    protected executeSuper(stats: SuperData): void {
        this.attacker.scene.spawnAreaAt("tether", this.attacker.playerIndex || 0, this.attacker.x, this.attacker.y);
    }

}
