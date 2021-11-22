/**
 * @license
 * Copyright 2021 The Chromium Authors. All rights reserved.
 * Use of this source code is governed by a BSD-style license that can be
 * found in the LICENSE file.
 */

import '@gerritcodereview/typescript-api/gerrit';
import './binary-size';

window.Gerrit.install(async plugin => {
  plugin.registerCustomComponent('change-view-integration', 'binary-size');
});
