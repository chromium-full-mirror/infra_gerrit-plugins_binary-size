// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

  var BASE_URL = 'https://cr-buildbucket.appspot.com/_ah/api/buildbucket/v1';

  Gerrit.install(function(self) {
    // Currently only supported in PolyGerrit.
    if (!window.Polymer) { return; }

    var element;
    var loadElement = new Promise(function(resolve, reject) {
      Polymer.Base.importHref(self.url('/static/cr-buildbucket-view.html'),
          resolve, reject);
    });

    self.on('showchange', function(change, revision) {
      loadElement.then(function() {
        if (!element) {
          element = createElement();
        }
        configureElement(element, change, revision);
        appendElementToPage();
        element.reload();
      }).catch(function() {
        console.error('Could not load buildbucket element');
      });
    });

    function configureElement(el, change, revision) {
      el.projectName = change.project;
      el.changeNum = change._number;
      el.validPatchNums = computeValidPatchNums(change, revision._number);
    }

    function computeValidPatchNums(change, patchNum) {
      var validKinds = ['TRIVIAL_REBASE', 'NO_CHANGE', 'NO_CODE_CHANGE'];
      var revisions = [];
      for (var revision in change.revisions) {
        if (!change.revisions.hasOwnProperty(revision)) { continue; }
        revisions.push(change.revisions[revision]);
      }
      revisions.sort(function(a, b) {
        // Reverse sort.
        return a._number < b._number;
      });
      var patchNums = [];
      for (var i = 0; i < revisions.length; i++) {
        if (revisions[i]._number > patchNum) {
          // Patches after the one we're displaying don't count.
          continue;
        }
        patchNums.push(revisions[i]._number);
        if (validKinds.indexOf(revisions[i].kind) === -1) {
          // If this revision was a non-trivial change,
          // don't consider patchsets prior to it.
          break;
        }
      }
      return patchNums;
    }

    function createElement() {
      var el = document.createElement('cr-buildbucket-view');
      el.pluginContext = self;
      el.baseURL = BASE_URL;
      return el;
    }

    function appendElementToPage() {
      var appEl = Polymer.dom(document).querySelector('gr-app');
      var changeView = Polymer.dom(appEl.root).querySelector('gr-change-view');
      var messageList =
          Polymer.dom(changeView.root).querySelector('gr-messages-list');
      Polymer.dom(messageList.parentNode).insertBefore(element, messageList);
    }
  });
})();
