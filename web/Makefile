# Copyright 2022 The Chromium Authors. All rights reserved.
# Use of this source code is governed by a BSD-style license that can be
# found in the LICENSE file.

.PHONY: test

test:
	bazel test --test_output=all //plugins/binary-size/web:web_test_runner

lint_test:
	bazel test //plugins/binary-size/web:lint_test

lint_fix:
	bazel run //plugins/binary-size/web:lint_bin -- --fix "./"

build:
	bazel build //plugins/binary-size/web:binary-size && \
	cp -f ../../../bazel-bin/plugins/binary-size/web/binary-size.js ../
