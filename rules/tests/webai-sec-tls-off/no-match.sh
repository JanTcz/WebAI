#!/bin/sh
set -eu
curl -sS --cacert "$CA" -o health.json "https://$LAB/api/health"
kubectl get pods -k overlays/lab
