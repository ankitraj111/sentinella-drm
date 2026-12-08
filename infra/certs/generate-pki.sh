#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="$(cd "$(dirname "$0")" && pwd)/generated"
mkdir -p "$OUT_DIR"

echo "Generating Sentinella Root CA (ECDSA P-256)..."
openssl ecparam -name prime256v1 -genkey -noout -out "$OUT_DIR/ca.key"
openssl req -x509 -new -nodes -key "$OUT_DIR/ca.key" -sha256 -days 3650 \
  -subj "/C=US/O=Sentinella DRM/OU=Apple Platform Security/CN=Sentinella Root CA" \
  -out "$OUT_DIR/ca.crt"

echo "Generating Envoy Server Certificate..."
openssl ecparam -name prime256v1 -genkey -noout -out "$OUT_DIR/server.key"
openssl req -new -key "$OUT_DIR/server.key" \
  -subj "/C=US/O=Sentinella DRM/CN=localhost" \
  -out "$OUT_DIR/server.csr"

cat > "$OUT_DIR/server_ext.cnf" <<EOF
subjectAltName = DNS:localhost,IP:127.0.0.1
extendedKeyUsage = serverAuth
EOF

openssl x509 -req -in "$OUT_DIR/server.csr" -CA "$OUT_DIR/ca.crt" -CAkey "$OUT_DIR/ca.key" \
  -CAcreateserial -out "$OUT_DIR/server.crt" -days 825 -sha256 -extfile "$OUT_DIR/server_ext.cnf"

generate_device_cert() {
  local DEVICE_ID="$1"
  local MODEL="$2"
  echo "Generating X.509 Secure Enclave style cert for $DEVICE_ID ($MODEL)..."
  openssl ecparam -name prime256v1 -genkey -noout -out "$OUT_DIR/${DEVICE_ID}.key"
  openssl req -new -key "$OUT_DIR/${DEVICE_ID}.key" \
    -subj "/C=US/O=Apple Device Attestation/OU=$MODEL/CN=$DEVICE_ID" \
    -out "$OUT_DIR/${DEVICE_ID}.csr"
  openssl x509 -req -in "$OUT_DIR/${DEVICE_ID}.csr" -CA "$OUT_DIR/ca.crt" -CAkey "$OUT_DIR/ca.key" \
    -CAcreateserial -out "$OUT_DIR/${DEVICE_ID}.crt" -days 365 -sha256

  local SERIAL
  SERIAL=$(openssl x509 -in "$OUT_DIR/${DEVICE_ID}.crt" -noout -serial | cut -d= -f2)
  local FINGERPRINT
  FINGERPRINT=$(openssl x509 -in "$OUT_DIR/${DEVICE_ID}.crt" -noout -fingerprint -sha256 | cut -d= -f2)
  echo "  -> Serial: $SERIAL | SHA256: $FINGERPRINT"
}

generate_device_cert "iphone-17-pro-001" "iPhone17,1"
generate_device_cert "macbook-m4-max-002" "Mac16,1"
generate_device_cert "apple-tv-4k-003" "AppleTV14,1"

echo "PKI artifacts written to $OUT_DIR"
