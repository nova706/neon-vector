export const REVIVE_CONFIG = {
    radius: 56,           // Distance in pixels a teammate must stand within
    duration: 2.5,        // Seconds to complete a revive (faster with multiple teammates)
    decayRate: 0.4,       // How fast progress drains if teammates step out of range
    reviveHealthRatio: 0.5, // Restores 50% max HP on revive
} as const;

export const PlayerConfig = {
    radius: 15,
    maxHealth: 220,
    healthRegen: 30,
    healthRegenDelay: 3,
    maxOvershield: 50,
    damageTakenMultiplier: 1,
    moveSpeed: 250,
    damageMultiplier: 1.0,
    attackSpeedMultiplier: 1.0,
    superCooldownMultiplier: 1.0,
    abilityCooldownMultiplier: 1.0
};
