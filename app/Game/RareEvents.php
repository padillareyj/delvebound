<?php

namespace App\Game;

/**
 * Rare between-encounter events on a trip (DESIGN.md §4.5.1).
 * Definitions live in balance.json → rare_events (no DB table).
 */
final class RareEvents
{
    private const BUFF_LABEL = [
        'might' => 'Might',
        'stoneskin' => 'Stoneskin',
        'luck' => 'Fortune',
    ];

    /** Roll after a won encounter. Returns a pool entry or null. Consumes RNG either way when rolls remain. */
    public static function maybePick(array $balance, array $place, Rng $rng, int $already): ?array
    {
        $cfg = $balance['rare_events'] ?? null;
        if (! is_array($cfg)) {
            return null;
        }
        $max = (int) ($cfg['max_per_trip'] ?? 1);
        if ($already >= $max) {
            return null;
        }
        if ($rng->random() >= (float) ($cfg['chance_after_win'] ?? 0)) {
            return null;
        }
        $pool = [];
        foreach ($cfg['pool'] ?? [] as $entry) {
            if (! is_array($entry) || empty($entry['code'])) {
                continue;
            }
            if (isset($entry['min_rec_level']) && (int) $place['rec_level'] < (int) $entry['min_rec_level']) {
                continue;
            }
            $types = $entry['place_types'] ?? null;
            if (is_array($types) && $types !== [] && ! in_array($place['place_type'] ?? '', $types, true)) {
                continue;
            }
            $pool[] = $entry;
        }
        if ($pool === []) {
            return null;
        }

        return Loot::weightedPick($pool, $rng, fn (array $row) => (float) ($row['weight'] ?? 1));
    }

    /**
     * Shrine: heal + optional combat buff for the rest of the trip.
     * Mutates $actor, $buffs, and $stats (luck) in place.
     *
     * @return array{code:string,after_seq:int,heal:int,buff:?string,gold:int,summary:string}
     */
    public static function applyShrine(
        array $cfg,
        array &$actor,
        int $maxHp,
        array &$buffs,
        array &$stats,
        array $balance,
        Rng $rng,
        int $afterSeq,
    ): array {
        $healPct = (float) ($cfg['shrine_heal_pct'] ?? 0.35);
        $heal = Numbers::halfUp($maxHp * $healPct);
        $actor['hp'] = min($maxHp, (int) $actor['hp'] + $heal);

        $granted = null;
        $buffPool = $cfg['shrine_buffs'] ?? [];
        if (is_array($buffPool) && $buffPool !== []) {
            $picked = Loot::weightedPick($buffPool, $rng, fn (array $row) => (float) ($row['weight'] ?? 1));
            $candidate = is_array($picked) ? ($picked['buff'] ?? null) : null;
            if (is_string($candidate) && $candidate !== '' && ! in_array($candidate, $buffs, true)) {
                $buffs[] = $candidate;
                self::applyBuffToActor($candidate, $actor, $stats, $balance);
                $granted = $candidate;
            }
        }

        $label = $granted ? (self::BUFF_LABEL[$granted] ?? $granted) : null;
        $summary = $label
            ? "Wayside shrine restored {$heal} HP and granted {$label}."
            : "Wayside shrine restored {$heal} HP.";

        return [
            'code' => 'shrine',
            'after_seq' => $afterSeq,
            'heal' => $heal,
            'buff' => $granted,
            'gold' => 0,
            'summary' => $summary,
        ];
    }

    /**
     * Wandering merchant: a purse of gold scaled to the place's recommended level.
     *
     * @return array{code:string,after_seq:int,heal:int,buff:?string,gold:int,summary:string}
     */
    public static function applyMerchant(array $cfg, array $place, int $afterSeq): array
    {
        $per = (int) ($cfg['merchant_gold_per_rec'] ?? 12);
        $gold = max(1, $per * max(1, (int) ($place['rec_level'] ?? 1)));
        $summary = "A wandering merchant traded a spare purse: +{$gold} g.";

        return [
            'code' => 'merchant',
            'after_seq' => $afterSeq,
            'heal' => 0,
            'buff' => null,
            'gold' => $gold,
            'summary' => $summary,
        ];
    }

    /** Build an ambush pack from the place's trash spawns (never the place boss). */
    public static function buildAmbushGroup(array $place, Rng $rng, array $balance): array
    {
        $cfg = $balance['rare_events'] ?? [];
        $spawns = $place['spawns'] ?? [];
        if ($spawns === []) {
            return [];
        }
        $row = Loot::weightedPick($spawns, $rng, fn (array $entry) => (float) ($entry['weight'] ?? 1));
        if (! is_array($row) || empty($row['monster'])) {
            return [];
        }
        $extra = (int) ($cfg['ambush_extra_size'] ?? 1);
        $cap = (int) ($cfg['ambush_size_cap'] ?? 4);
        $size = min($cap, max(1, (int) ($row['max_group'] ?? 1) + $extra));
        $mult = (float) ($cfg['ambush_stat_mult'] ?? 1.2);
        $base = $row['monster'];
        $boosted = $base;
        foreach (['hp', 'attack', 'defense', 'mres'] as $key) {
            $boosted[$key] = max(1, Numbers::halfUp((int) ($base[$key] ?? 1) * $mult));
        }
        $boosted['xp'] = Numbers::halfUp((int) ($base['xp'] ?? 0) * $mult);
        $boosted['gold_min'] = Numbers::halfUp((int) ($base['gold_min'] ?? 0) * $mult);
        $boosted['gold_max'] = max($boosted['gold_min'], Numbers::halfUp((int) ($base['gold_max'] ?? 0) * $mult));
        $boosted['is_boss'] = false;

        return self::monsterActors($boosted, $size, $balance);
    }

    private static function applyBuffToActor(string $buff, array &$actor, array &$stats, array $balance): void
    {
        $b = $balance['buffs'] ?? [];
        if ($buff === 'might') {
            $actor['attack'] = Numbers::halfUp((int) $actor['attack'] * (float) ($b['might_attack_mult'] ?? 1.15));
        } elseif ($buff === 'stoneskin') {
            $actor['defense'] = Numbers::halfUp((int) $actor['defense'] * (float) ($b['stoneskin_mult'] ?? 1.15));
            $actor['mres'] = Numbers::halfUp((int) $actor['mres'] * (float) ($b['stoneskin_mult'] ?? 1.15));
        } elseif ($buff === 'luck') {
            $cap = (float) ($balance['derived']['luck_cap'] ?? 1.5);
            $stats['luck'] = min($cap, (float) ($stats['luck'] ?? 0) + (float) ($b['lucky_charm_luck'] ?? 0.2));
        }
    }

    /** @return list<array> */
    private static function monsterActors(array $monster, int $count, array $balance): array
    {
        $actors = [];
        for ($i = 1; $i <= $count; $i++) {
            $actors[] = [
                'name' => $count > 1 ? "{$monster['name']} #{$i}" : $monster['name'],
                'base_name' => $monster['name'],
                'monster_id' => $monster['id'] ?? null,
                'code' => $monster['code'] ?? null,
                'hp' => (int) $monster['hp'],
                'max_hp' => (int) $monster['hp'],
                'attack' => (int) $monster['attack'],
                'defense' => (int) $monster['defense'],
                'mres' => (int) $monster['mres'],
                'speed' => (int) $monster['speed'],
                'crit' => (float) $monster['crit_pct'],
                'crit_mult' => (float) $balance['derived']['crit_mult_base'],
                'dodge' => (float) $monster['dodge_pct'],
                'damage_type' => $monster['damage_type'],
                'tie' => $i,
                'level' => (int) $monster['level'],
                'xp' => (int) $monster['xp'],
                'gold_min' => (int) $monster['gold_min'],
                'gold_max' => (int) $monster['gold_max'],
                'drop_chance' => (float) $monster['drop_chance'],
                'loot_table' => $monster['loot_table'] ?? null,
                'is_boss' => false,
            ];
        }

        return $actors;
    }
}
