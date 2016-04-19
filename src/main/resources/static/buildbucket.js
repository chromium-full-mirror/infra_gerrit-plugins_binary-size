// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

  var BASE_URL = 'https://cr-buildbucket.appspot.com/_ah/api/buildbucket/v1';

  Gerrit.install(function(self) {
    // Currently only supported in PolyGerrit.
    if (!window.Polymer) { return; }

    self.on('showchange', function(change, revision) {
      Polymer.Base.importHref(self.url('/static/cr-buildbucket-view.html'),
          handleElementLoad.bind(self, change, revision),
          handleElementLoadError.bind(self));
    });

    function handleElementLoad(change, revision, e) {
      var el = document.createElement('cr-buildbucket-view');
      el.pluginContext = this;
      el.projectName = change.project;
      el.changeNum = change._number;
      el.patchNum = revision._number;
      el.baseURL = BASE_URL;

      var appEl = Polymer.dom(document).querySelector('gr-app');
      var changeView = Polymer.dom(appEl.root).querySelector('gr-change-view');
      var messageList =
          Polymer.dom(changeView.root).querySelector('gr-messages-list');
      Polymer.dom(messageList.parentNode).insertBefore(el, messageList);
    }

    function handleElementLoadError(e) {
      console.error('Could not load buildbucket element');
    }
  });
})();
