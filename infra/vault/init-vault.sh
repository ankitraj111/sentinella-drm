#!/usr/bin/env bash
set -euo pipefail

export VAULT_ADDR="${VAULT_ADDR:-http://127.0.0.1:8200}"
export VAULT_TOKEN="${VAULT_TOKEN:-sentinella-dev-root-token}"

echo "Enabling KV v2 and Transit engines in HashiCorp Vault..."
vault secrets enable -path=sentinella kv-v2 2>/dev/null || true
vault secrets enable transit 2>/dev/null || true

vault write -f transit/keys/sentinella-device-kek type="aes256-gcm96"
vault kv put sentinella/master \
  hmac_master_seed="sentinella-apple-grade-hmac-master-seed-2026" \
  fairplay_ask="00112233445566778899AABBCCDDEEFF"

echo "Vault initialized for Sentinella DRM."
