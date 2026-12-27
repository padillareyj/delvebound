<?php

namespace Tests\Unit;

use App\Game\MailReport;
use App\Game\RareEvents;
use App\Game\Rng;
use App\Game\Trip;

class RareEventsTest extends GameTestCase
{
    private function withEvents(array $overrides = []): array
    {
        $balance = self::$balance;
        $balance['rare_events'] = array_merge($balance['rare_events'] ?? [], [
            'chance_after_win' => 1.0,
            'max_per_trip' => 1,
            'shrine_heal_pct' => 0.35,
            'merchant_gold_per_rec' => 12,
            'ambush_stat_mult' => 1.2,
            'ambush_extra_size' => 1,
            'ambush_size_cap' => 4,
            'pool' => [['code' => 'merchant', 'weight' => 1]],
            'shrine_buffs' => [
                ['buff' => 'might', 'weight' => 1],
            ],
        ], $overrides);

        return $balance;
    }

    public function test_merchant_adds_scaled_gold_and_appears_in_mail(): void
    {
        $ctx = $this->fightContext(monsterHp: 5, monsterAttack: 1, encounters: [1, 1]);
        $ctx['balance'] = $this->withEvents(['pool' => [['code' => 'merchant', 'weight' => 1]]]);
        $result = Trip::resolve($ctx, Rng::trip(11, 1));

        $this->assertSame('cleared', $result['outcome']);
        $this->assertCount(1, $result['events']);
        $this->assertSame('merchant', $result['events'][0]['code']);
        $this->assertSame(24, $result['events'][0]['gold']); // 12 · rec_level 2
        $pouch = array_sum(array_column($result['encounters'], 'gold'));
        $this->assertSame($pouch + 24, $result['gold_gained']);

        [, $body, $payload] = MailReport::render($result, 1, '2026-12-02 00:00:00', 1);
        $this->assertStringContainsString('wandering merchant', strtolower($body));
        $this->assertSame('merchant', $payload['events'][0]['code']);
    }

    public function test_shrine_heals_and_grants_buff(): void
    {
        $ctx = $this->fightContext(monsterHp: 5, monsterAttack: 1, encounters: [1, 1]);
        $ctx['balance'] = $this->withEvents([
            'pool' => [['code' => 'shrine', 'weight' => 1]],
            'shrine_buffs' => [['buff' => 'might', 'weight' => 1]],
        ]);
        $result = Trip::resolve($ctx, Rng::trip(11, 1));

        $this->assertSame('shrine', $result['events'][0]['code']);
        $this->assertSame('might', $result['events'][0]['buff']);
        $this->assertGreaterThan(0, $result['events'][0]['heal']);
        $this->assertContains('might', $result['buffs']);
    }

    public function test_ambush_adds_an_extra_encounter(): void
    {
        $ctx = $this->fightContext(monsterHp: 5, monsterAttack: 1, encounters: [1, 1]);
        $ctx['balance'] = $this->withEvents(['pool' => [['code' => 'ambush', 'weight' => 1]]]);
        $result = Trip::resolve($ctx, Rng::trip(11, 1));

        $this->assertSame('cleared', $result['outcome']);
        $this->assertCount(1, $result['events']);
        $this->assertSame('ambush', $result['events'][0]['code']);
        $this->assertCount(2, $result['encounters']);
        $this->assertSame('ambush', $result['encounters'][1]['event_code']);
        $this->assertSame(1, $result['encounters_planned']);
        $this->assertSame(2, $result['encounters_won']);
    }

    public function test_max_one_rare_event_per_trip(): void
    {
        $ctx = $this->fightContext(monsterHp: 5, monsterAttack: 1, encounters: [3, 3]);
        $ctx['balance'] = $this->withEvents([
            'chance_after_win' => 1.0,
            'max_per_trip' => 1,
            'pool' => [['code' => 'merchant', 'weight' => 1]],
        ]);
        $result = Trip::resolve($ctx, Rng::trip(99, 2));
        $this->assertCount(1, $result['events']);
    }

    public function test_rare_events_are_deterministic(): void
    {
        $ctx = $this->fightContext(monsterHp: 5, monsterAttack: 1, encounters: [2, 2]);
        $ctx['balance'] = $this->withEvents(['pool' => [
            ['code' => 'shrine', 'weight' => 1],
            ['code' => 'merchant', 'weight' => 1],
            ['code' => 'ambush', 'weight' => 1],
        ]]);
        $a = Trip::resolve($ctx, Rng::trip(42, 7));
        $b = Trip::resolve($ctx, Rng::trip(42, 7));
        $this->assertSame($a['events'], $b['events']);
        $this->assertSame($a['outcome'], $b['outcome']);
        $this->assertSame($a['gold_gained'], $b['gold_gained']);
    }

    public function test_maybe_pick_respects_place_type_filter(): void
    {
        $balance = $this->withEvents([
            'chance_after_win' => 1.0,
            'pool' => [['code' => 'merchant', 'weight' => 1, 'place_types' => ['cave']]],
        ]);
        $place = ['place_type' => 'forest', 'rec_level' => 2];
        $this->assertNull(RareEvents::maybePick($balance, $place, Rng::trip(1, 1), 0));
    }
}
