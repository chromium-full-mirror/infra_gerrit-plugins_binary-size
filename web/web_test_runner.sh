#!/bin/bash

set -euo pipefail

./$1 --config $2 \
  --dir 'plugins/binary-size/web/_bazel_ts_out_tests' \
  --test-files 'plugins/binary-size/web/_bazel_ts_out_tests/*_test.js' \
  --ts-config="plugins/binary-size/web/tsconfig.json"
