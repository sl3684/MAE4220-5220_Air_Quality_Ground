#!/usr/bin/env bash

set -euo pipefail

API_URL="${1:-http://localhost:3000/api/readings}"

echo "Using API endpoint: ${API_URL}"
echo "Inserting 3 sensor readings..."

curl -sS -X POST "${API_URL}" \
  -H "Content-Type: application/json" \
  -d '{
    "device_id":"gva-batch-01",
    "name":"Batch Insert Sensor 01",
    "status":"normal",
    "lastUpdated":"2026-04-15T23:10:00Z",
    "methane":1.95,
    "h2s":0.03,
    "voc":55,
    "nox":19,
    "lat":42.8712,
    "lng":-76.9901
  }'
echo

curl -sS -X POST "${API_URL}" \
  -H "Content-Type: application/json" \
  -d '{
    "device_id":"gva-batch-02",
    "name":"Batch Insert Sensor 02",
    "status":"warning",
    "lastUpdated":"2026-04-15T23:10:05Z",
    "methane":3.62,
    "h2s":0.08,
    "voc":122,
    "nox":44,
    "lat":42.8667,
    "lng":-76.9814
  }'
echo

curl -sS -X POST "${API_URL}" \
  -H "Content-Type: application/json" \
  -d '{
    "device_id":"gva-batch-03",
    "name":"Batch Insert Sensor 03",
    "status":"alert",
    "lastUpdated":"2026-04-15T23:10:10Z",
    "methane":7.84,
    "h2s":0.31,
    "voc":248,
    "nox":90,
    "lat":42.8795,
    "lng":-76.9763
  }'
echo

echo "Done. 3 sensor readings submitted."
