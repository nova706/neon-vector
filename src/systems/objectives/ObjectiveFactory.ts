import type { ObjectiveHandler } from "../../interfaces/ObjectiveHandler";
import type { NeonVectorScene } from "../../scene/NeonVectorScene";
import type { ObjectiveType } from "../../types";
import { ObjectiveCapturePoints } from "./ObjectiveCapturePoints";
import { ObjectiveCheckpoints } from "./ObjectiveCheckpoints";
import { ObjectiveOrbDunk } from "./ObjectiveOrbDunk";

type Constructor = new (scene: NeonVectorScene) => ObjectiveHandler

const REGISTRY: Record<ObjectiveType, Constructor> = {
    capture: ObjectiveCapturePoints,
    checkpoints: ObjectiveCheckpoints,
    orb_dunk: ObjectiveOrbDunk,
};

export const ObjectiveFactory = {
    create(scene: NeonVectorScene, type: ObjectiveType): ObjectiveHandler {
        const ObjectiveHandlerClass = REGISTRY[type];
        if (!ObjectiveHandlerClass) throw new Error(`ObjectiveHandler type ${type} not found`);
        return new ObjectiveHandlerClass(scene);
    }
}
