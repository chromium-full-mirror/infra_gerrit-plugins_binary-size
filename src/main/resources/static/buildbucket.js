// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function(window) {
  'use strict';

  var BASE_URL = 'https://cr-buildbucket.appspot.com/_ah/api/buildbucket/v1';
  var ELEMENT = '/static/cr-buildbucket-view.html';

  function BuildBucketPlugin(gerritPlugin) {
    this._gerritPlugin = gerritPlugin;
  }

  BuildBucketPlugin.prototype._element = null;

  BuildBucketPlugin.prototype.addEventListeners = function() {
    this._gerritPlugin.on('showchange', this.handleShowChange.bind(this));
  };

  BuildBucketPlugin.prototype.loadElement = function() {
    return new Promise(function(resolve, reject) {
      Polymer.Base.importHref(this._gerritPlugin.url(ELEMENT), resolve, reject);
    }.bind(this));
  };

  BuildBucketPlugin.prototype.handleShowChange = function(change, revision) {
    this.loadElement().then(function() {
      if (!this._element) {
        this._element = this.createElement();
      }
      this.configureElement(change, revision);
      this.appendElementToPage();
      this._element.reload();
    }.bind(this)).catch(function(err) {
      console.error('Could not load buildbucket element', err);
    });
  };

  BuildBucketPlugin.prototype.createElement = function() {
    var el = document.createElement('cr-buildbucket-view');
    el.pluginContext = this._gerritPlugin;
    el.baseUrl = BASE_URL;
    return el;
  };

  BuildBucketPlugin.prototype.configureElement = function(change, revision) {
    this._element.change = change;
    this._element.revision = revision;
  };

  BuildBucketPlugin.prototype.appendElementToPage = function() {
    var appEl = Polymer.dom(document).querySelector('gr-app');
    var changeView = Polymer.dom(appEl.root).querySelector('gr-change-view');
    var messageList =
        Polymer.dom(changeView.root).querySelector('gr-messages-list');
    Polymer.dom(messageList.parentNode).insertBefore(this._element,
        messageList);
  };

  // Gerrit may not be defined (say, in a test environment).
  if (window.Gerrit) {
    Gerrit.install(function(self) {
      // Currently only supported in PolyGerrit.
      if (!window.Polymer) { return; }

      var plugin = new BuildBucketPlugin(self);
      plugin.addEventListeners();

    }, '0.1');
  }

  window.__BuildBucketPlugin = window.__BuildBucketPlugin || BuildBucketPlugin;
})(window);
