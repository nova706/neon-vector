export type EnemyType = "chaser" | "exploder" | "ranger" | "splitter" | "tank" | "flanker" | "shielder" | "seeker" | "seeker_cage" | "seeker_nest" | "snake";
export const ENEMY_TYPES: EnemyType[] = ["chaser", "exploder", "ranger", "splitter", "tank", "flanker", "shielder", "seeker_nest", "snake"];

export type BossType = "architect" | "warden" | "singularity" | "serpent";
export const BOSS_TYPES: BossType[] = ["architect", "warden", "singularity", "serpent"];

export interface EnemyAttack {
    range: number;
    cooldown: number;
    damage: number;
    knockback: number;
    chargeTime?: number;
    damageArea?: number;
    duration?: number;
}

export interface EnemySpawnProfile {
    threat: number;         // Cost against the room's active threat budget
    maxAlive: number;       // Hard concurrency cap in the room at once
    unlockProgress: number; // 0.0 = Wave 1, 0.5 = halfway to targetEndWave, 1.0 = targetEndWave
    startWeight: number;    // Spawn weight when unlocked
    endWeight: number;      // Spawn weight at targetEndWave
}

export interface EnemyConfig {
    health: number;
    speed: number;
    radius: number;
    color: number;
    meleeDamage: number;
    meleeCooldown: number;
    meleeKnockback: number;
    spawn?: EnemySpawnProfile;
    attacks?: Record<string, EnemyAttack>;
}

export const ENEMY_CONFIG: Record<EnemyType | BossType, EnemyConfig> = {
    chaser: {
        health: 65,
        speed: 86,
        radius: 13,
        color: 0xff456b,
        meleeDamage: 15,
        meleeKnockback: 100,
        meleeCooldown: .5,
        spawn: { threat: 1, maxAlive: 12, unlockProgress: 0.0, startWeight: 50, endWeight: 18 },
    },
    flanker: {
        health: 92,
        speed: 150,
        radius: 12,
        color: 0xf7e85a,
        meleeDamage: 18,
        meleeKnockback: 100,
        meleeCooldown: .5,
        spawn: { threat: 1.5, maxAlive: 6, unlockProgress: 0.0, startWeight: 40, endWeight: 20 },
    },
    exploder: {
        health: 95,
        speed: 68,
        radius: 16,
        color: 0xff653c,
        meleeDamage: 10,
        meleeKnockback: 0,
        meleeCooldown: .5,
        spawn: { threat: 1.5, maxAlive: 5, unlockProgress: 0.05, startWeight: 20, endWeight: 28 },
        attacks: {
            explode: { range: 150, damage: 110, knockback: 400, cooldown: .5, chargeTime: 1.5 }
        }
    },
    ranger: {
        health: 80,
        speed: 58,
        radius: 14,
        color: 0xbd72ff,
        meleeDamage: 10,
        meleeKnockback: 0,
        meleeCooldown: .5,
        spawn: { threat: 2.5, maxAlive: 3, unlockProgress: 0.1, startWeight: 15, endWeight: 32 },
        attacks: {
            ranged_beam: { range: 300, damage: 7, knockback: 110, cooldown: 1 }
        }
    },
    seeker: {
        health: 30,
        speed: 340,
        radius: 9,
        color: 0xffcc33,
        meleeDamage: 12,
        meleeKnockback: 0,
        meleeCooldown: 0.5,
    },
    seeker_cage: {
        health: 140,
        speed: 0,
        radius: 26,
        color: 0x33e6ff,
        meleeDamage: 0,
        meleeKnockback: 0,
        meleeCooldown: 1,
    },
    seeker_nest: {
        health: 40,
        speed: 0,
        radius: 18,
        color: 0xffaa00,
        meleeDamage: 0,
        meleeKnockback: 0,
        meleeCooldown: 1,
        spawn: { threat: 2.5, maxAlive: 2, unlockProgress: 0.15, startWeight: 10, endWeight: 24 },
        attacks: {
            trigger: { range: 190, damage: 0, knockback: 0, cooldown: 0, chargeTime: 1.4, duration: 10 },
        },
    },
    snake: {
        health: 40,
        speed: 140,
        radius: 7,
        color: 0x39ff14,
        meleeDamage: 10,
        meleeKnockback: 50,
        meleeCooldown: .5,
        spawn: { threat: 1.5, maxAlive: 5, unlockProgress: 0.15, startWeight: 10, endWeight: 24 },
        attacks: {
            acidPool: { range: 300, damage: 45, knockback: 0, cooldown: 1, chargeTime: 0, duration: 2, damageArea: 44 },
        },
    },
    splitter: {
        health: 55,
        speed: 77,
        radius: 15,
        color: 0xff5bca,
        meleeDamage: 11,
        meleeKnockback: 100,
        meleeCooldown: .5,
        spawn: { threat: 2, maxAlive: 4, unlockProgress: 0.15, startWeight: 12, endWeight: 30 },
    },
    shielder: {
        health: 150,
        speed: 52,
        radius: 17,
        color: 0x55f6ff,
        meleeDamage: 6,
        meleeKnockback: 100,
        meleeCooldown: .5,
        spawn: { threat: 3, maxAlive: 2, unlockProgress: 0.2, startWeight: 8, endWeight: 28 },
    },
    tank: {
        health: 260,
        speed: 50,
        radius: 23,
        color: 0xff653c,
        meleeDamage: 30,
        meleeKnockback: 300,
        meleeCooldown: .5,
        spawn: { threat: 4, maxAlive: 2, unlockProgress: 0.25, startWeight: 6, endWeight: 26 },
    },

    // Bosses
    architect: {
        health: 3600,
        speed: 55,
        radius: 34,
        color: 0x55f6ff,
        meleeDamage: 90,
        meleeKnockback: 100,
        meleeCooldown: .5,
        attacks: {
            lasers: { range: Infinity, damage: 700, knockback: 5, cooldown: 2.5, chargeTime: .95, duration: 2 },
            meteors: { range: Infinity, damage: 90, knockback: 200, cooldown: 2.2, chargeTime: .8, damageArea: 78, duration: 4 }
        }
    },
    warden: {
        health: 4200,
        speed: 95,
        radius: 38,
        color: 0xff5e7e,
        meleeDamage: 110,
        meleeKnockback: 100,
        meleeCooldown: .5,
        attacks: {
            dash: { range: 400, damage: 180, knockback: 800, cooldown: 1.9, chargeTime: .8 },
            slam: { range: 195, damage: 180, knockback: 620, cooldown: 2.1, chargeTime: .8 }
        }
    },
    singularity: {
        health: 4000,
        speed: 40,
        radius: 36,
        color: 0xb967ff,
        meleeDamage: 110,
        meleeKnockback: 100,
        meleeCooldown: .5,
        attacks: {
            pull: { range: 320, damage: 90, knockback: 200, cooldown: 2.4, chargeTime: 0, duration: 2.0 },
            spawnExploders: { range: Infinity, damage: 0, knockback: 0, cooldown: 1.8, chargeTime: .7 }
        }
    },
    serpent: {
        health: 3900,
        speed: 115,
        radius: 28,
        color: 0x39ff14,
        meleeDamage: 95,
        meleeKnockback: 240,
        meleeCooldown: 0.5,
        attacks: {
            spit: { range: 520, damage: 75, knockback: 120, cooldown: 1.9, chargeTime: 0.55 },
            lunge: { range: 560, damage: 150, knockback: 650, cooldown: 2.3, chargeTime: 0.7, duration: 0.55 },
            coil: { range: 360, damage: 45, knockback: 180, cooldown: 2.6, chargeTime: 0.4, duration: 2.6, damageArea: 44 },
        },
    },
};
