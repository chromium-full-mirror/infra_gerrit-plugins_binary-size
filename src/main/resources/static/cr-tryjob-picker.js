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
     * Construct build requests for selected builds.
     *
     * @param {Object[]} selectedBuilds
     * @param {string} opId base client operation ID for these requests.
     * @return {Object} An array of build requests.
     */
    _getBuildRequests(selectedBuilds, opId) {
      const reqs = [];

      // This must be deterministic via sorting so that operation IDs are
      // consistently generated.
      for (const k of Object.keys(selectedBuilds).sort()) {
        if (k === '__lastUpdated') {
          continue;
        }

        const val = selectedBuilds[k];
        const tags = [
          this._buildSetTag,
          'user_agent:gerrit',
        ];
        if (val.bucket.toLowerCase().indexOf('master.') === 0) {
          tags.push('master:' + val.bucket.toLowerCase());
        }
        const parameters = this._getParameters(val.bucket, val.builder);
        reqs.push({
          client_operation_id: `${opId}:${val.bucket}:${val.builder}`,
          bucket: val.bucket,
          tags,
          parameters_json: JSON.stringify(parameters),
        });
      }

      return reqs;
    },

    /**
     * Schedule builds on the currently selected builders.
     *
     * Regenerate client operation id if needed.
     * @return {Promise} Resolves to an array of created builds.
     * Returns a rejected promise if at least one scheduling request fails.
     */
    _scheduleSelectedBuilds() {
      this._clientOperationId = (
          this._clientOperationId || this._getClientOperationId());
      const reqs = this._getBuildRequests(
          this._selectedBuilds, this._clientOperationId);
      return this.$.client.scheduleBuilds(reqs).then((results) => {
        for (const r of results) {
          if (r.error) {
            return Promise.reject(r.error);
          }
        }
        return results.map((r) => r.build);
      });
    },

    /**
     * Handle the tap event which schedules builds.
     *
     * This involves making a client operation ID, setting up authentication if
     * necessary, sending the request and handling the response.
     *
     * @param {Event} e A user tap event.
     */
    _handleAddTap(e) {
      e.preventDefault();
      this._onAddTap();
    },

    _onAddTap() {
      this.disabled = true;
      // Set up authentication and schedule selected builds.
      return this.$.client.getOAuthToken().then(
          () => this._scheduleSelectedBuilds()
      ).then((builds) => {
        // All builds have been successfully scheduled.
        this._reset();
        this.fire('close', null, {bubbles: false});
      }).catch((err) => {
        // If at least one build failed, show the error to the user
        // suggest for them to retry.
        //
        // Do not reset client operation ID to prevent the successful builds
        // from being scheduled more than once.
        // TODO(nodir): remove this logic. Client operation id is retained
        // only for 1m on the server. Instead deselect successful builders.

        // TODO(nodir): use a better alerting mechanism. Maybe something like
        // https://chromium.googlesource.com/infra/gerrit-plugins/tricium/+/master/src/main/resources/static/tricium-feedback-button.js#91
        alert('There was a problem creating builds. Please try again.');
        console.warn('Failed to schedule builds:', err);
      }).then(() => {
        // In any case, reenable the element.
        this.disabled = false;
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
