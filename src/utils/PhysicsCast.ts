import Phaser from "phaser";

export interface SpatialEntity {
    x: number;
    y: number;
    radius?: number;
    alive?: boolean;
    body?: Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody | null;
}

export interface CastHit<T extends SpatialEntity> {
    target: T;
    x: number;
    y: number;
    distance: number;
    /** Distance along the aim axis from the origin */
    along: number;
    /** Perpendicular offset from the aim centerline (0 = dead-center hit) */
    across: number;
}

export interface RaycastOptions<T extends SpatialEntity> {
    x: number;
    y: number;
    angle: number;
    range: number;
    /** Beam half-width (0 for thin ray) */
    radius?: number;
    targets?: Iterable<T>;
    blockers?: Phaser.Physics.Arcade.StaticGroup | Iterable<BlockerObject>;
    /** Stop at the first target hit (true for single-target bullets, false for piercing beams) */
    stopAtFirstHit?: boolean;
    filter?: (target: T) => boolean;
}

export interface RaycastResult<T extends SpatialEntity> {
    hits: CastHit<T>[];
    endX: number;
    endY: number;
    distance: number;
    hitWall: boolean;
}

export interface ConeCastOptions<T extends SpatialEntity> {
    x: number;
    y: number;
    angle: number;
    range: number;
    /** Total cone angle in radians (e.g. Math.PI / 4 for 45 degrees) */
    spread: number;
    targets: Iterable<T>;
    blockers?: Phaser.Physics.Arcade.StaticGroup | Iterable<BlockerObject>;
    filter?: (target: T) => boolean;
}

export interface BlockerObject {
    body?: Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody | null;
}

export class PhysicsCast {
    /** Fast boolean LOS check between two points */
    public static hasLineOfSight(
        x1: number,
        y1: number,
        x2: number,
        y2: number,
        blockers: Phaser.Physics.Arcade.StaticGroup | Iterable<BlockerObject>,
        radius = 0
    ): boolean {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy);
        if (dist <= 0.001) return true;

        const wallDist = this.findNearestBlockerDistance(x1, y1, dx / dist, dy / dist, dist, radius, blockers);
        return wallDist >= dist;
    }

    /** Thin or thick (beam) raycast, clipped by blockers and sorted nearest-first */
    public static raycast<T extends SpatialEntity>(opts: RaycastOptions<T>): RaycastResult<T> {
        const { x, y, angle, range, radius = 0, targets, blockers, stopAtFirstHit = false, filter } = opts;
        const dirX = Math.cos(angle);
        const dirY = Math.sin(angle);

        // 1. Find earliest wall/blocker intersection to clamp ray length
        let maxDist = range;
        let hitWall = false;

        if (blockers) {
            const wallDist = this.findNearestBlockerDistance(x, y, dirX, dirY, range, radius, blockers);
            if (wallDist < maxDist) {
                maxDist = wallDist;
                hitWall = true;
            }
        }

        // 2. Test targets against the clamped ray
        const hits: CastHit<T>[] = [];
        if (targets) {
            for (const target of targets) {
                if (target.alive === false) continue;
                if (filter && !filter(target)) continue;

                const hitDist = this.intersectRayCircle(
                    x,
                    y,
                    dirX,
                    dirY,
                    maxDist,
                    target.x,
                    target.y,
                    (target.radius ?? 0) + radius
                );

                if (hitDist !== null) {
                    const toX = target.x - x;
                    const toY = target.y - y;
                    const along = toX * dirX + toY * dirY;
                    const across = Math.abs(toX * dirY - toY * dirX);

                    hits.push({
                        target,
                        x: x + dirX * hitDist,
                        y: y + dirY * hitDist,
                        distance: hitDist,
                        along,
                        across,
                    });
                }
            }
        }

        // 3. Sort closest-to-farthest
        hits.sort((a, b) => a.distance - b.distance);

        // 4. If non-piercing and we hit a target, stop the beam on that first target
        if (stopAtFirstHit && hits.length > 0) {
            hits.length = 1;
            maxDist = hits[0].distance;
            hitWall = false;
        }

        return {
            hits,
            endX: x + dirX * maxDist,
            endY: y + dirY * maxDist,
            distance: maxDist,
            hitWall,
        };
    }

    /** Cone query (for burst/shotgun weapons), sorted nearest-first with optional wall LOS */
    public static overlapCone<T extends SpatialEntity>(opts: ConeCastOptions<T>): CastHit<T>[] {
        const { x, y, angle, range, spread, targets, blockers, filter } = opts;
        const halfSpread = spread * 0.5;
        const cosHalfSpread = Math.cos(halfSpread);
        const dirX = Math.cos(angle);
        const dirY = Math.sin(angle);
        const hits: CastHit<T>[] = [];

        for (const target of targets) {
            if (target.alive === false) continue;
            if (filter && !filter(target)) continue;

            const toX = target.x - x;
            const toY = target.y - y;
            const centerDist = Math.hypot(toX, toY);
            const targetRadius = target.radius ?? 0;

            // Broadphase distance check (accounts for target radius)
            if (centerDist - targetRadius > range) continue;

            // Cone angle check using dot product (no atan2 needed!)
            if (centerDist > 0.001) {
                const dot = (toX * dirX + toY * dirY) / centerDist;
                if (dot < cosHalfSpread) continue;
            }

            // Wall occlusion check (only runs for targets actually inside the cone)
            if (blockers && !this.hasLineOfSight(x, y, target.x, target.y, blockers)) {
                continue;
            }

            const along = toX * dirX + toY * dirY;
            const across = Math.abs(toX * dirY - toY * dirX);

            hits.push({
                target,
                x: target.x,
                y: target.y,
                distance: Math.max(0, centerDist - targetRadius),
                along,
                across,
            });
        }

        hits.sort((a, b) => a.distance - b.distance);
        return hits;
    }

    public static overlapCircle<T extends SpatialEntity>(
        opts: Omit<ConeCastOptions<T>, "angle" | "spread">
    ): CastHit<T>[] {
        return this.overlapCone({ ...opts, angle: 0, spread: Math.PI * 2 });
    }

    // --- Internal Geometry Primitives (Zero Allocations) ---

    private static findNearestBlockerDistance(
        x: number,
        y: number,
        dirX: number,
        dirY: number,
        maxDist: number,
        pad: number,
        blockers: Phaser.Physics.Arcade.StaticGroup | Iterable<BlockerObject>
    ): number {
        const list = "getChildren" in blockers
            ? (blockers.getChildren() as unknown as BlockerObject[])
            : blockers;
        let best = maxDist;

        for (const obj of list) {
            const b = obj.body;
            if (!b || !b.enable) continue;

            // 1. Always check the unpadded wall box first so starting inside a wall (or flush against it)
            // immediately blocks at t = 0 instead of skipping due to tmin < 0.
            const t1 = (b.x - x) / dirX;
            const t2 = (b.x + b.width - x) / dirX;
            const t3 = (b.y - y) / dirY;
            const t4 = (b.y + b.height - y) / dirY;

            const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
            const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));

            if (tmax >= 0 && tmin <= tmax) {
                const hitT = Math.max(0, tmin);
                if (hitT < best) best = hitT;
            }

            // 2. If casting with a radius/padding, only use the padded box when the origin
            // starts outside the padded box (tminPadded >= 0); otherwise let the unpadded
            // wall box above stop the beam cleanly at the actual wall face.
            if (pad > 0) {
                const pt1 = (b.x - pad - x) / dirX;
                const pt2 = (b.x + b.width + pad - x) / dirX;
                const pt3 = (b.y - pad - y) / dirY;
                const pt4 = (b.y + b.height + pad - y) / dirY;

                const ptmin = Math.max(Math.min(pt1, pt2), Math.min(pt3, pt4));
                const ptmax = Math.min(Math.max(pt1, pt2), Math.max(pt3, pt4));

                if (ptmax >= 0 && ptmin <= ptmax && ptmin >= 0 && ptmin < best) {
                    best = ptmin;
                }
            }
        }

        return best;
    }

    private static intersectRayCircle(
        rx: number,
        ry: number,
        dirX: number,
        dirY: number,
        maxDist: number,
        cx: number,
        cy: number,
        r: number
    ): number | null {
        const toX = cx - rx;
        const toY = cy - ry;
        const proj = toX * dirX + toY * dirY;

        // Circle center is behind the ray origin (unless origin is already inside circle)
        if (proj < -r) return null;

        const closestDistSq = toX * toX + toY * toY - proj * proj;
        const rSq = r * r;
        if (closestDistSq > rSq) return null;

        const halfChord = Math.sqrt(rSq - closestDistSq);
        const hitDist = Math.max(0, proj - halfChord);

        return hitDist <= maxDist ? hitDist : null;
    }
}
