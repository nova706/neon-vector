import type { Attacker } from "../../interfaces/Attacker";
import type { StatusEffect } from "./Stats";

export const SuperBubbleBuff: StatusEffect = {
    id: 'super_bubble',
    duration: 0.15,
    traits: ['invulnerable', 'suppress_attack'],
    modifiers: [
        { stat: 'healthRegen', op: 'percentMult', value: 1.50 },
    ],
};

export const DamageTotem: StatusEffect = {
    id: 'super_totem',
    duration: 0.15,
    modifiers: [
        { stat: 'healthRegen', op: 'percentMult', value: 1.50 },
        { stat: 'healthRegenDelay', op: 'flat', value: 0 },
        { stat: 'damageMultiplier', op: 'percentAdd', value: 0.25 },
        { stat: 'damageTakenMultiplier', op: 'percentAdd', value: -0.25 },
        { stat: 'abilityCooldownMultiplier', op: 'percentMult', value: 1.50 },
    ],
};

export const Invisibility = (duration: number): StatusEffect => {
    return {
        id: 'invisibility',
        duration: duration,
        traits: ['invisible']
    }
}

export const Shielded = (shieldedBy: Attacker): StatusEffect => {
    return {
        id: 'shielded',
        duration: 0.15,
        traits: ['invulnerable'],
        source: shieldedBy
    };
}

export const PlayerCountModifier = (playerCount: number): StatusEffect => {
    const scale = 1 + Math.max(0, playerCount - 1) * 0.15;

    return {
        id: 'boss_player_modifier',
        duration: Infinity,
        modifiers: [
            { stat: 'maxHealth', op: 'percentMult', value: scale },
        ]
    };
}

export const WaveModifier = (wave: number): StatusEffect => {
    const healthScale = 1 + (wave - 1) * 0.055;
    const moveSpeedScale = 1 + (wave - 1) * 0.018;
    const damageScale = 1 + (wave - 1) * 0.055;

    return {
        id: 'wave_modifier',
        duration: Infinity,
        modifiers: [
            { stat: 'maxHealth', op: 'percentMult', value: healthScale },
            { stat: 'damageMultiplier', op: 'percentMult', value: damageScale },
            { stat: 'moveSpeed', op: 'percentMult', value: moveSpeedScale }
        ]
    };
}

export const Immune: StatusEffect = {
    id: 'immune',
    duration: Infinity,
    traits: ['invulnerable']
}

export const HitIFrame: StatusEffect = {
    id: 'hit_iframes',
    duration: 0.42,
    traits: ['invulnerable']
};
