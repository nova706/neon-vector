import type { AreaType } from "../../data/AreaData";
import { AreaBarrierEntity } from "./AreaBarrierEntity";
import { AreaBlackholeEntity } from "./AreaBlackholeEntity";
import { AreaBubbleEntity } from "./AreaBubbleEntity";
import { AreaCaptureEntity } from "./AreaCaptureEntity";
import { AreaCheckpointEntity } from "./AreaCheckpointEntity";
import type { AreaEntity } from "./AreaEntity";
import { AreaMineEntity } from "./AreaMineEntity";
import { AreaTetherEntity } from "./AreaTetherEntity";
import { AreaWellEntity } from "./AreaWellEntity";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import { AreaOrbTriggerEntity } from "./AreaOrbTriggerEntity";
import { AreaAcidPoolEntity } from "./AreaAcidPoolEntity";

type Constructor = new (
    scene: NeonVectorScene,
    x: number,
    y: number,
    kind: AreaType,
    owner: number) => AreaEntity

const REGISTRY: Record<AreaType, Constructor> = {
    barrier: AreaBarrierEntity,
    blackhole: AreaBlackholeEntity,
    bubble: AreaBubbleEntity,
    capture: AreaCaptureEntity,
    checkpoint: AreaCheckpointEntity,
    mine: AreaMineEntity,
    tether: AreaTetherEntity,
    totem: AreaWellEntity,
    dunk_zone: AreaOrbTriggerEntity,
    orb_pickup: AreaOrbTriggerEntity,
    acid_pool: AreaAcidPoolEntity
};

export const AreaFactory = {
    create(
        scene: NeonVectorScene,
        type: AreaType,
        owner: number,
        x: number,
        y: number,
    ): AreaEntity {
        const EntityClass = REGISTRY[type];
        if (!EntityClass) throw new Error(`Area type ${type} not found`);
        const area = new EntityClass(scene, x, y, type, owner);
        return area;
    }
}
