import type { SuperData } from "../../data/SuperData";
import { SuperBase } from "./SuperBase";

export class SuperNova extends SuperBase {

    radius:number = 270;
    damage: number = 360;
    knockback: number = 460;
    color: number = 0xfff3a1;

    protected executeSuper(stats: SuperData): void {
        this.attacker.scene.damageEnemiesNear(this.attacker.x, this.attacker.y, this.radius, this.damage, this.knockback, this.attacker);
        this.attacker.scene.effectsManager.addExpandingRing(this.attacker.x, this.attacker.y, this.radius, this.color, 0.38);
        this.attacker.scene.effectsManager.emitParticles(this.attacker.x, this.attacker.y, this.color, 20);
    }

}
