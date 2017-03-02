// Copyright 2017 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

  Polymer({
    is: 'cr-tryjob-picker',

    properties: {
      baseUrl: String,
      change: Object,
      revision: Object,
      oauthToken: String,
      pluginConfig: Object,
      disabled: {
        type: Boolean,
        value: false,
        reflectToAttribute: true,
      },

      _clientOperationId: String,
      _buildSetTag: {
        type: String,
        computed: '_computeBuildSetTag(pluginConfig, change._number, ' +
            'revision._number)',
      },
      _selectedBuilds: {
        type: Object,
        value: function() { return {__lastUpdated: 0}; },
      },
    },

    _computeBucketFilterFn: function(filterStr) {
      if (filterStr.length === 0) {
        return function() { return true; };
      }
      filterStr = filterStr.toLowerCase();
      return function(bucket) {
        return !!bucket.builders.find(function(builder) {
          return builder.name.toLowerCase().indexOf(filterStr) !== -1;
        });
      };
    },

    _computeBuilderFilterFn: function(filterStr) {
      if (filterStr.length === 0) {
        return function() { return true; };
      }
      filterStr = filterStr.toLowerCase();
      return function(builder) {
        return builder.name.toLowerCase().indexOf(filterStr) !== -1;
      };
    },

    _computeAddButtonDisabled: function(changeRecord, disabled) {
      return disabled ||
          (changeRecord && Object.keys(changeRecord.base || {}).length === 1);
    },

    _builderKey: function(bucket, builder) {
      return bucket + ':' + builder;
    },

    _computeChecked: function(bucket, builder) {
      return !!this._selectedBuilds[this._builderKey(bucket, builder)];
    },

    _handleCheckboxChange: function(e) {
      var el = e.target;
      var bucket = el.getAttribute('data-bucket');
      var builder = el.value;
      if (el.checked) {
        this._selectedBuilds[this._builderKey(bucket, builder)] =
            {bucket: bucket, builder: builder};
      } else {
        delete this._selectedBuilds[this._builderKey(bucket, builder)];
      }
      // This is needed because the builder key has dots in the string, so it
      // can’t be used as a path to set (or notify on). Another property is
      // created that can be updated and watched to trigger an update.
      this.set(['_selectedBuilds', '__lastUpdated'], Date.now());
    },

    _computeBuildSetTag: function(config, changeNum, patchNum) {
      return 'buildset:patch/gerrit/' + config.gerritHost + '/' +
          changeNum + '/' + patchNum;
    },

    _getClientOperationId: function() {
      return 'opid:' + Date.now() + ':' + Math.random().toString(36);
    },

    _getParameters: function(bucket, builder) {
      var parameters = {
        builder_name: builder,
        changes: [{
          author: {email: this.change.owner.email},
          revision: this.revision.commit.commit,
          branch: this.change.branch,
          project: this.change.project,
          repo_url: 'https://' + this.pluginConfig.gitHost + '/' +
              this.change.project,
          url: 'https://' + this.pluginConfig.gerritHost + '/c/' +
              this.change._number + '/' + this.revision._number,
        }],
        properties: {
          patch_gerrit_url: 'https://' + this.pluginConfig.gerritHost,
          patch_issue: this.change._number,
          patch_project: this.change.project,
          patch_ref: this.revision.ref,
          patch_repository_url: 'https://' + this.pluginConfig.gitHost + '/' +
              this.change.project,
          patch_set: this.revision._number,
          patch_storage: 'gerrit',
        },
      };
      if (bucket.toLowerCase().indexOf('master.') === 0) {
        parameters.properties.master = 'master:' + bucket.toLowerCase();
      }
      return parameters;
    },

    _getTriggerPayload: function(selectedBuilds, opId) {
      var payload = {builds: []};

      // This must be deterministic via sorting so that operation IDs are
      // consistently generated.
      var keys = Object.keys(selectedBuilds).sort();
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!selectedBuilds.hasOwnProperty(k) || k === '__lastUpdated') {
          continue;
        }

        var val = selectedBuilds[k];
        var tags = [
          this._buildSetTag,
          'user_agent:gerrit',
          'builder:' + val.builder,
        ];
        if (val.bucket.toLowerCase().indexOf('master.') === 0) {
          tags.push('master:' + val.bucket.toLowerCase());
        }
        var parameters = this._getParameters(val.bucket, val.builder);
        payload.builds.push({
          client_operation_id: opId + ':' + val.bucket + ':' + val.builder,
          bucket: val.bucket,
          tags: tags,
          parameters_json: JSON.stringify(parameters),
        });
      }

      return payload;
    },

    _sendTriggerRequest: function(selectedBuilds, opId) {
      var payload = this._getTriggerPayload(selectedBuilds, opId);
      var headers = new Headers({
        'Authorization': 'Bearer ' + this.oauthToken,
        'Content-Type': 'application/json',
      });
      return fetch(this.baseUrl + '/builds/batch', {
        method: 'PUT',
        headers: headers,
        body: JSON.stringify(payload),
      });
    },

    _handleTriggerResponse: function(resp) {
      this.disabled = false;

      resp.json().then(function(obj) {
        if (!resp.ok) {
          var message = obj.error.message || 'error code: ' + obj.error.code;
          alert('There was a problem scheduling your build: ' + message);
          return;
        }

        // If at least one build fails, then an error is shown to the user
        // instructing them to retry. The client operation ID is not cleared to
        // prevent the successful builds from being triggered more than once.
        for (var i = 0; i < obj.results.length; i++) {
          var r = obj.results[i];
          if (r.error) {
            alert('There was a problem scheduling your build(s): ' +
                r.error.message + '. Please try again.');
            return;
          }
        }
        this._reset();
        this.fire('close', null, {bubbles: false});
      }.bind(this));
    },

    _handleAddTap: function(e) {
      e.preventDefault();
      this.disabled = true;
      this._clientOperationId =
          this._clientOperationId || this._getClientOperationId();
      this._sendTriggerRequest(this._selectedBuilds, this._clientOperationId)
          .then(this._handleTriggerResponse.bind(this))
          .catch(function(err) {
        this.disabled = false;
        alert('There was a problem scheduling your build. Please try again.');
        console.error(err);
      }.bind(this));
    },

    _reset: function() {
      this._clientOperationId = null;
      this._selectedBuilds = {__lastUpdated: 0};
      this._uncheckAllBoxes();
    },

    _uncheckAllBoxes: function() {
      // Programmatically changing the checked attribute does not trigger a
      // change event, which means that binding the value to _selectedBuilds
      // won’t actually cause the checkbox to be unchecked. This must be done
      // manually.
      var els = Polymer.dom(this.root).querySelectorAll(
          'input[type="checkbox"]');
      for (var i = 0; i < els.length; i++) {
        els[i].checked = false;
      }
    },

    _handleCancelTap: function(e) {
      e.preventDefault();
      this._reset();
      this.fire('close', null, {bubbles: false});
    },
  });
})();
