import type { SuperData } from "../../data/SuperData";
import { SuperBase } from "./SuperBase";

export class SuperBubble extends SuperBase {

    protected executeSuper(stats: SuperData): void {
        this.attacker.scene.spawnAreaAt("bubble", this.attacker.playerIndex || 0, this.attacker.x, this.attacker.y);
    }
}
