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
      plugin: Object,
      pluginConfig: Object,
      disabled: {
        type: Boolean,
        value: false,
        reflectToAttribute: true,
      },

      _filter: {
        type: String,
        value: '',
        observer: '_filterChanged',
      },
      _matchesFilter: Function,  // string => boolean
      _filterClass: String,
      _clientOperationId: String,
      _buildSetTag: {
        type: String,
        computed: '_computeBuildSetTag(pluginConfig, change._number, ' +
            'revision._number)',
      },
      _selectedBuilds: {
        type: Object,
        value() { return {__lastUpdated: 0}; },
      },
    },

    _filterChanged(newValue) {
      try {
        const exp = new RegExp(newValue, 'i');
        this._matchesFilter = s => exp.test(s);
        this._filterClass = '';
      } catch (e) {
        this._matchesFilter = s => false;
        this._filterClass = 'error';
        console.warn('invalid regexp +"' + newValue + '":', e);
      }
    },

    _computeBucketFilterFn(builderPredicate) {
      return bucket => bucket.builders.some(builderPredicate);
    },

    _computeAddButtonDisabled(changeRecord, disabled) {
      return disabled ||
          (changeRecord && Object.keys(changeRecord.base || {}).length === 1);
    },

    _builderKey(bucket, builder) {
      return bucket + ':' + builder;
    },

    _computeChecked(bucket, builder) {
      return !!this._selectedBuilds[this._builderKey(bucket, builder)];
    },

    /**
     * Update the state to select or deselect a builder.
     *
     * @param {Event} e A checkbox change event.
     */
    _handleCheckboxChange(e) {
      const el = e.target;
      const bucket = el.getAttribute('data-bucket');
      const builder = el.value;
      if (el.checked) {
        this._selectedBuilds[this._builderKey(bucket, builder)] =
              {bucket, builder};
      } else {
        delete this._selectedBuilds[this._builderKey(bucket, builder)];
      }
      // This is needed because the builder key has dots in the string, so it
      // can't be used as a path to set (or notify on). Another property is
      // created that can be updated and watched to trigger an update.
      this.set(['_selectedBuilds', '__lastUpdated'], Date.now());
    },

    _computeBuildSetTag(config, changeNum, patchNum) {
      if (!config) {
        return '';
      }
      return 'buildset:patch/gerrit/' + config.gerritHost + '/' +
          changeNum + '/' + patchNum;
    },

    /**
     * Construct a string used to uniquely identify a trigger operation.
     *
     * @return {string} A client operation ID string.
     */
    _getClientOperationId() {
      return 'opid:' + Date.now() + ':' + Math.random().toString(36);
    },

    /**
     * Construct the parameters object with information about this patch.
     *
     * @param {string} bucket Bucket name.
     * @param {string} builder Builder name.
     * @return {Object} The parameters object.
     */
    _getParameters(bucket, builder) {
      const parameters = {
        builder_name: builder,
        changes: [{
          author: {email: this.change.owner.email},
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

    /**
     * Construct the payload object for the Buildbucket trigger request.
     *
     * @param {Object[]} selectedBuilds
     * @param {string} opId Client operation ID for this request.
     * @return {Object} The request body to send to Buildbucket.
     */
    _getTriggerPayload(selectedBuilds, opId) {
      const payload = {builds: []};

      // This must be deterministic via sorting so that operation IDs are
      // consistently generated.
      const keys = Object.keys(selectedBuilds).sort();
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (!selectedBuilds.hasOwnProperty(k) || k === '__lastUpdated') {
          continue;
        }

        const val = selectedBuilds[k];
        const tags = [
          this._buildSetTag,
          'user_agent:gerrit',
          'builder:' + val.builder,
        ];
        if (val.bucket.toLowerCase().indexOf('master.') === 0) {
          tags.push('master:' + val.bucket.toLowerCase());
        }
        const parameters = this._getParameters(val.bucket, val.builder);
        payload.builds.push({
          client_operation_id: opId + ':' + val.bucket + ':' + val.builder,
          bucket: val.bucket,
          tags,
          parameters_json: JSON.stringify(parameters),
        });
      }

      return payload;
    },

    /**
     * Handle the response from after triggering, surfacing error messages.
     *
     * @param {Response} resp The Response from the trigger request.
     */
    _handleTriggerResponse(resp) {
      this.disabled = false;

      resp.json().then((obj) => {
        if (obj.error) {
          const message = obj.error.message || 'error code: ' + obj.error.code;
          alert('There was a problem scheduling your build: ' + message);
          return;
        }

        // If at least one build fails, then an error is shown to the user
        // instructing them to retry. The client operation ID is not cleared to
        // prevent the successful builds from being triggered more than once.
        for (let i = 0; i < obj.results.length; i++) {
          const r = obj.results[i];
          if (r.error) {
            alert('There was a problem scheduling your build(s): ' +
                r.error.message + '. Please try again.');
            return;
          }
        }
        this._reset();
        this.fire('close', null, {bubbles: false});
      });
    },

    /**
     * Handle the tap event which triggers builds to start.
     *
     * This involves making a client operation ID, setting up authentication if
     * necessary, sending the request and handling the response.
     *
     * @param {Event} e A user tap event.
     */
    _handleAddTap(e) {
      e.preventDefault();
      this.disabled = true;
      this._clientOperationId =
          this._clientOperationId || this._getClientOperationId();
      this.$.client.getOAuthToken().then(() => {
        const payload = this._getTriggerPayload(this._selectedBuilds,
            this._clientOperationId);
        this.$.client.sendTriggerBuildRequest(payload).then(
            this._handleTriggerResponse.bind(this)).catch((err) => {
              this.disabled = false;
              alert('There was a problem scheduling your build. ' +
                  'Please try again.');
              console.error(err);
            });
      }).catch((err) => {
        this.disabled = false;
        alert('There was a problem refreshing the OAuth token. ' +
            'Please try again.');
        console.error(err);
      });
    },


    /** Reset the state of the picker element. */
    _reset() {
      this._clientOperationId = null;
      this._filter = '';
      this._selectedBuilds = {__lastUpdated: 0};
      this._uncheckAllBoxes();
    },

    /** Uncheck all builder checkboxes. */
    _uncheckAllBoxes() {
      // Programmatically changing the checked attribute does not trigger a
      // change event, which means that binding the value to _selectedBuilds
      // won't actually cause the checkbox to be unchecked. This must be done
      // manually.
      const els = Polymer.dom(this.root).querySelectorAll(
          'input[type="checkbox"]');
      for (let i = 0; i < els.length; i++) {
        els[i].checked = false;
      }
    },

    _handleCancelTap(e) {
      e.preventDefault();
      this.fire('close', null, {bubbles: false});
      this._reset();
    },
  });
})();
