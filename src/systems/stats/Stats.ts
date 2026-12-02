import type { Attacker } from "../../interfaces/Attacker";

export type StatType = 
    // Survivability (Capacities & Rates)
    | 'maxHealth'          // Base: 100 (Buffed by perks/upgrades)
    | 'healthRegen'        // Base: 10 HP/sec
    | 'healthRegenDelay'
    | 'maxOvershield'      // Base: 50 (Cap for overshields)
    | 'damageTakenMultiplier' // Base: 1.0 (0.7 = 30% DR, 1.3 = 30% Weakened)

    // Movement
    | 'moveSpeed'          // Base: 225

    // Offense (Multipliers applied to whatever weapon is equipped)
    | 'damageMultiplier'     // Base: 1.0 (1.25 = +25% Empowered)
    | 'attackSpeedMultiplier' // Base: 1.0 (1.2 = +20% faster firing)

    // Abilities & Super Cooldown
    | 'superCooldownMultiplier'    // Base: 1.0 (2.0 = cooldown ticks twice as fast)
    | 'abilityCooldownMultiplier'  // Base: 1.0 (2.0 = cooldown ticks twice as fast)

export type ModifierOp = 'flat' | 'percentAdd' | 'percentMult';

export interface StatModifier {
    stat: StatType;
    value: number;
    op: ModifierOp;
}

export type StatusEffectTrait =
    | "suppress_attack"
    | "invulnerable"
    | "invisible"
    | "carrying"

export type StatusEffectId =
    | "super_bubble"
    | "super_tether"
    | "super_totem"
    | "hit_iframes"
    | "invisibility"
    | "slow"
    | "shielded"
    | "boss_player_modifier"
    | "immune"
    | "wave_modifier"
    | "staggered"
    | "burdened"

export interface StatusEffect {
    id: StatusEffectId;       // e.g., 'damage_totem', 'tether_weaken', 'blink_invuln'
    duration: number;         // Remaining time in seconds (Infinity for passive/aura)
    source?: Attacker;
    modifiers?: StatModifier[];
    traits?: StatusEffectTrait[];

    // Optional hooks for complex mechanics (like sharing or DoTs)
    onTick?: (target: Attacker, delta: number) => void;
    onTakeDamage?: (target: Attacker, amount: number, source?: Attacker) => void;
    onExpire?: (target: Attacker) => void
}
