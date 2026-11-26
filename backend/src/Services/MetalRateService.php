<?php

namespace App\Services;

use PDO;

/**
 * Talks to the IBJA-sourced bullion API (https://api.dharun.dev/v1/bullion),
 * verified live shape:
 *   { data: { date, rates: [ {metal, purity, karat?, session, rupees, unit, perGram, ...}, ... ] },
 *     meta: { source, retrieved, note } }
 * Gold entries already carry an explicit per-karat `perGram` for 24K/23.9K/
 * 22K/18K/14K — those are used AS-IS, never re-derived. Silver/platinum give
 * `purity: "999"` with no karat field. Only a purity this project tracks that
 * the API does NOT return directly (e.g. 20K gold, 925 sterling silver) is
 * derived, and only via an explicit fineness ratio against a purity the API
 * DID return for the same metal — documented here, never silently assumed.
 *
 * A fetch never overwrites `metal_rates.current_rate_per_gram` with a
 * zero/invalid value, and never touches a purity whose mode is 'manual'.
 */
class MetalRateService
{
    public function __construct(private PDO $pdo, private array $config) {}

    public function refresh(bool $force = false): array
    {
        $cacheMinutes = (int) SettingsService::get($this->pdo, 'metal_rate_cache_minutes', '10');
        $lastFetch = SettingsService::get($this->pdo, 'last_bullion_fetch_at');
        if (!$force && $lastFetch !== null) {
            $elapsedMinutes = (time() - strtotime($lastFetch)) / 60;
            if ($elapsedMinutes < $cacheMinutes) {
                return ['cached' => true, 'last_fetched_at' => $lastFetch, 'updated' => [], 'errors' => []];
            }
        }

        $apiRates = $this->fetchFromApi();
        if ($apiRates === null) {
            return ['cached' => false, 'fetch_failed' => true, 'updated' => [], 'errors' => ['Bullion API unreachable or returned an invalid response — existing rates kept unchanged.']];
        }

        $updated = [];
        $errors = [];
        $purities = $this->allPurities();

        foreach ($purities as $purity) {
            $perGram = $this->resolvePerGram($purity, $apiRates);
            if ($perGram === null) {
                continue; // nothing usable for this purity (e.g. diamond) — leave untouched
            }
            if ($perGram['value'] <= 0) {
                $errors[] = "Skipped {$purity['karat_label']}: API/derived rate was zero or invalid, kept previous rate.";
                continue;
            }

            $this->pdo->prepare('INSERT INTO metal_rate_history (metal_type_id, purity_id, rate_per_gram, source, session, rate_date) VALUES (:m, :p, :r, :src, :sess, :d)')
                ->execute([
                    'm' => $purity['metal_type_id'], 'p' => $purity['id'], 'r' => $perGram['value'],
                    'src' => $perGram['source'], 'sess' => $perGram['session'] ?? null, 'd' => $apiRates['date'] ?? date('Y-m-d'),
                ]);

            $this->pdo->prepare(
                'UPDATE metal_rates SET last_api_rate_per_gram = :r, last_api_fetched_at = NOW(),
                 current_rate_per_gram = IF(mode = \'api\', :r2, current_rate_per_gram)
                 WHERE metal_type_id = :m AND purity_id = :p'
            )->execute(['r' => $perGram['value'], 'r2' => $perGram['value'], 'm' => $purity['metal_type_id'], 'p' => $purity['id']]);

            $updated[] = ['purity_id' => $purity['id'], 'karat_label' => $purity['karat_label'], 'rate_per_gram' => $perGram['value'], 'source' => $perGram['source']];
        }

        SettingsService::set($this->pdo, 'last_bullion_fetch_at', date('Y-m-d H:i:s'));

        return ['cached' => false, 'updated' => $updated, 'errors' => $errors];
    }

    private function fetchFromApi(): ?array
    {
        $ch = curl_init($this->config['bullion']['url']);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => $this->config['bullion']['timeout_seconds'],
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
        ]);
        $body = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        curl_close($ch);

        if ($body === false || $curlError !== '' || $httpCode !== 200) {
            return null;
        }
        $json = json_decode($body, true);
        if (!is_array($json) || !isset($json['data']['rates']) || !is_array($json['data']['rates'])) {
            return null;
        }
        return ['date' => $json['data']['date'] ?? null, 'rates' => $json['data']['rates']];
    }

    private function allPurities(): array
    {
        $stmt = $this->pdo->query(
            'SELECT p.*, mt.code AS metal_code FROM purities p JOIN metal_types mt ON mt.id = p.metal_type_id WHERE p.is_active = 1'
        );
        return $stmt->fetchAll();
    }

    /** @return array{value: float, source: string, session: ?string}|null */
    private function resolvePerGram(array $purity, array $apiRates): ?array
    {
        if (!in_array($purity['metal_code'], ['gold', 'silver', 'platinum'], true)) {
            return null; // e.g. diamond — not a by-weight bullion metal
        }

        $sameMetalRates = array_values(array_filter(
            $apiRates['rates'],
            fn($r) => strtolower($r['metal'] ?? '') === $purity['metal_code']
        ));
        if (empty($sameMetalRates)) {
            return null;
        }

        // Direct match: gold by karat label, silver/platinum by purity fineness.
        foreach ($sameMetalRates as $r) {
            $directMatch = $purity['metal_code'] === 'gold'
                ? (strtoupper((string) ($r['karat'] ?? '')) === strtoupper($purity['karat_label']))
                : ((int) ($r['purity'] ?? 0) === (int) $purity['fineness_permille']);
            if ($directMatch && isset($r['perGram']) && is_numeric($r['perGram'])) {
                return ['value' => (float) $r['perGram'], 'source' => 'api', 'session' => $r['session'] ?? null];
            }
        }

        // No direct entry for this purity — derive via fineness ratio against the
        // highest-fineness entry the API DID return for the same metal (documented fallback).
        usort($sameMetalRates, fn($a, $b) => (int) ($b['purity'] ?? 0) <=> (int) ($a['purity'] ?? 0));
        $reference = $sameMetalRates[0];
        if (!isset($reference['perGram']) || !is_numeric($reference['perGram']) || (int) ($reference['purity'] ?? 0) <= 0) {
            return null;
        }
        $ratio = $purity['fineness_permille'] / (int) $reference['purity'];
        return ['value' => round((float) $reference['perGram'] * $ratio, 4), 'source' => 'derived', 'session' => $reference['session'] ?? null];
    }

    public function setManualRate(int $purityId, float $rate, int $userId): void
    {
        $row = $this->pdo->prepare('SELECT metal_type_id FROM purities WHERE id = :id');
        $row->execute(['id' => $purityId]);
        $metalTypeId = $row->fetchColumn();
        if (!$metalTypeId || $rate <= 0) {
            throw new \InvalidArgumentException('Invalid purity or rate');
        }

        $this->pdo->prepare(
            'UPDATE metal_rates SET mode = \'manual\', manual_rate_per_gram = :r, current_rate_per_gram = :r2, manual_set_by = :u, manual_set_at = NOW()
             WHERE metal_type_id = :m AND purity_id = :p'
        )->execute(['r' => $rate, 'r2' => $rate, 'u' => $userId, 'm' => $metalTypeId, 'p' => $purityId]);

        $this->pdo->prepare('INSERT INTO metal_rate_history (metal_type_id, purity_id, rate_per_gram, source, rate_date) VALUES (:m, :p, :r, \'manual\', CURDATE())')
            ->execute(['m' => $metalTypeId, 'p' => $purityId, 'r' => $rate]);
    }

    public function setMode(int $purityId, string $mode, int $userId): void
    {
        if (!in_array($mode, ['api', 'manual'], true)) {
            throw new \InvalidArgumentException('mode must be api or manual');
        }
        $this->pdo->prepare('UPDATE metal_rates SET mode = :mode WHERE purity_id = :p')->execute(['mode' => $mode, 'p' => $purityId]);
    }

    /** Current rate to bill against. Throws if the purity has never had a valid rate set (API or manual). */
    public function getCurrentRate(int $purityId): float
    {
        $stmt = $this->pdo->prepare('SELECT current_rate_per_gram FROM metal_rates WHERE purity_id = :p');
        $stmt->execute(['p' => $purityId]);
        $rate = (float) $stmt->fetchColumn();
        if ($rate <= 0) {
            throw new \RuntimeException('No valid metal rate is configured for this purity yet — set a manual rate or refresh the live rate before billing.');
        }
        return $rate;
    }

    public function getAll(): array
    {
        $stmt = $this->pdo->query(
            'SELECT mr.*, mt.name AS metal_name, mt.code AS metal_code, p.karat_label, p.fineness_permille
             FROM metal_rates mr JOIN metal_types mt ON mt.id = mr.metal_type_id JOIN purities p ON p.id = mr.purity_id
             WHERE p.is_active = 1 ORDER BY mt.id, p.sort_order'
        );
        return $stmt->fetchAll();
    }
}
