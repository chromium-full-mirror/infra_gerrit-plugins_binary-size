// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

'use strict';

if (window.Polymer) {
  Gerrit.install((plugin) => {
    const path = '/static/cr-buildbucket-view.html';
    Polymer.Base.importHref(plugin.url(path), () => {
      plugin.registerCustomComponent(
          'change-view-integration', 'cr-buildbucket-view');
    }, (err) => {
      console.error(`Failed to load cr-buildbucket-view: ${err}`);
    });
  });
}

