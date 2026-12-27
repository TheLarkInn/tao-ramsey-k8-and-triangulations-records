#!/usr/bin/env bash
set -euo pipefail
echo "=== 1. Independently verifying Terence Tao [89e] (Stage: F_2^13 & Stage: F_2^14 1,821.8x bound) ==="
(cd 89e && python3 verify_world_record_tao_89e.py && python3 verify_world_record_tao_89e_16384.py)
echo "=== 2. Independently verifying Terence Tao [111a] (Twin-K_44 6-stage AST-audited zero-float bound) ==="
(cd 111a && python3 verify_world_record_tao_111a.py)
echo "ALL ZERO-FLOAT IMPROVED BOUND VERIFIERS PASSED RC=0!"
