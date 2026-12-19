#!/bin/sh
set -eu
curl -sS -k "https://$LAB/api/health"
