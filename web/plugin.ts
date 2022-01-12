/**
 * @license
 * Copyright 2021 The Chromium Authors. All rights reserved.
 * Use of this source code is governed by a BSD-style license that can be
 * found in the LICENSE file.
 */

import '@gerritcodereview/typescript-api/gerrit';
import {ChecksFetcher} from './binary-size';
import {installChecksResult} from './checks-result';

window.Gerrit.install(async plugin => {
  const fetcher = new ChecksFetcher(plugin, 'cr-buildbucket.appspot.com');
  console.warn('registerd twice!!!')
  plugin.checks().register({
    fetch: changeData => fetcher.fetchChecks(changeData),
  });
  plugin.hook('check-result-expanded').onAttached(installChecksResult);
});
