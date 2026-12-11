#!/usr/bin/env bash
# Regenerate the synthetic data, models, reports and figures (~1 minute on a laptop CPU).
set -euo pipefail
cd "$(dirname "$0")/.."
python -m fintrac.train
python -m fintrac.train_links
echo "Done. Delete data/fintrac.db so the API re-seeds from the new demo data."
