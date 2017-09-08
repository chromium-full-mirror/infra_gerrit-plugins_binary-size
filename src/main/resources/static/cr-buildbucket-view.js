// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

  const EMAIL_SCOPE = 'email';
  const BUILDER_TAG_PREFIX = 'builder:';
  const DEFAULT_UPDATE_INTERVAL_MS = 1000 * 5;
  const MAX_UPDATE_INTERVAL_MS = 1000 * 60 * 5;

  let BuildStatus = {
    COMPLETED: 'COMPLETED',
    SCHEDULED: 'SCHEDULED',
    STARTED: 'STARTED',
  };

  let BuildResult = {
    CANCELED: 'CANCELED',
    FAILURE: 'FAILURE',
    SUCCESS: 'SUCCESS',
  };

  let BuildFailureReason = {
    BUILD_FAILURE: 'BUILD_FAILURE',
  };

  Polymer({
    is: 'cr-buildbucket-view',

    properties: {
      baseUrl: String,
      pluginContext: Object,
      projectName: String,
      change: Object,
      revision: Object,

      _validPatchNums: {
        type: Array,
        computed: '_computeValidPatchNums(change, revision._number)',
      },
      _buildResults: Array,
      _pluginConfig: Object,
      _email: String,
      _expBuildResults: {
        type: Array,
        value: function() { return []; },
      },
      _buildTags: {
        type: Array,
        computed: '_computeBuildTags(_pluginConfig, change._number, ' +
            '_validPatchNums)',
      },
      _loading: {
        type: Boolean,
        value: false,
      },
      _loggedIn: {
        type: Boolean,
        value: false,
      },
      _lastUpdate: String,
      _showExpBuilds: {
        type: Boolean,
        value: false,
      },
      _needsUpdate: {
        type: Boolean,
        value: false,
      },
      _updateIntervalMs: {
        type: Number,
        value: DEFAULT_UPDATE_INTERVAL_MS,
      },
      _updateTimeoutID: Number,
    },

    attached: function() {
      this.listen(document, 'visibilitychange', '_handleVisibilityChange');
    },

    detached: function() {
      this.unlisten(document, 'visibilitychange', '_handleVisibilityChange');
      window.clearTimeout(this._updateTimeoutID);

      // Because a reference to this element is maintained in buildbucket.js,
      // these properties should be cleared so that stale builds from other
      // changes are not shown while the new element is reloaded.
      this._buildResults = [];
      this._expBuildResults = [];
    },

    reload: function() {
      this._loading = true;
      window.clearTimeout(this._updateTimeoutID);

      let pluginName = this.pluginContext.getPluginName();
      let project = this.change.project;

      return this.$.client.getConfig(project, pluginName).then((config) => {
          this._pluginConfig = config;
        }).then(() => {
          this._refreshBuildResults().then(() => { this._loading = false; });
        });
    },

    _handleAuthChange: function(e) {
      this._loggedIn = !!e.detail.loggedIn;
    },

    _refreshBuildResults: function() {
      return this.$.client.getOAuthToken().then(() => {
        return this.$.client.getBuildResults(this._buildTags).then(
            (allBuilds) => {
              this._updateBuilds(allBuilds);
            }).catch((err) => {
              this._updateIntervalMs = Math.min(MAX_UPDATE_INTERVAL_MS,
                  (1 + Math.random()) * this._updateIntervalMs * 2);
              console.error(err);
            }).then(() => {
              this._updateTimeoutID =
                  window.setTimeout(this._updateTimerFired.bind(this),
                      this._updateIntervalMs);
            });
      });
    },

    _updateBuilds: function(allBuilds) {
      let builds = [];
      let experimentalBuilds = [];
      allBuilds.forEach((b) => {
        let params = {};
        try {
          params = JSON.parse(b.parameters_json);
        } catch (e) {
          console.error(e);
        }
        if (params.properties &&
            params.properties.category === 'cq_experimental') {
          experimentalBuilds.push(b);
        } else {
          builds.push(b);
        }
      });
      this._updateIntervalMs = DEFAULT_UPDATE_INTERVAL_MS;
      this._lastUpdate = new Date().toLocaleTimeString();
      this._buildResults = this._groupByBuilderTag(builds);
      this._expBuildResults = this._groupByBuilderTag(experimentalBuilds);
    },

    _handleVisibilityChange: function(e) {
      if (!document.hidden && this._needsUpdate) {
        this._refreshBuildResults();
        this._needsUpdate = false;
      }
    },

    _updateTimerFired: function() {
      if (document.hidden) {
        this._needsUpdate = true;
        return;
      }
      this._refreshBuildResults();
    },

    _groupByBuilderTag: function(builds) {
      let result = [];
      let builderTagToBuilds = {};
      for (let i = 0; i < builds.length; i++) {
        let build = builds[i];
        for (let j = 0; j < build.tags.length; j++) {
          let tag = build.tags[j];
          if (tag.indexOf(BUILDER_TAG_PREFIX) === 0) {
            builderTagToBuilds[tag] =
                (builderTagToBuilds[tag] || []).concat([build]);
            break;
          }
        }
      }
      for (let tag in builderTagToBuilds) {
        // Build order is deterministic and results are always ordered
        // newest-first.
        builderTagToBuilds[tag].reverse();
      }
      let keys = Object.keys(builderTagToBuilds).sort();
      for (let i = 0; i < keys.length; i++) {
        result.push(builderTagToBuilds[keys[i]]);
      }
      return result;
    },

    _computeValidPatchNums: function(change, patchNum) {
      let validKinds = ['TRIVIAL_REBASE', 'NO_CHANGE', 'NO_CODE_CHANGE'];
      let revisions = [];
      for (let revision in change.revisions) {
        if (!change.revisions.hasOwnProperty(revision)) { continue; }
        revisions.push(change.revisions[revision]);
      }
      revisions.sort((a, b) => {
        // Reverse sort.
        return b._number - a._number;
      });
      let patchNums = [];
      for (let i = 0; i < revisions.length; i++) {
        if (i == 0 && change.status === 'MERGED') {
          // Skip past the most recent patch on submitted CLs because the last
          // patchset is always the autogenerated one, which may or may not
          // count as a trivial change depending on the submit strategy.
          continue;
        }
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
    },

    _computeBuildTags: function(config, changeNum, validPatchNums) {
      if (!config) {
        return [];
      }
      return validPatchNums.map((patchNum) => {
        return 'buildset:patch/gerrit/' + config.gerritHost + '/' +
            changeNum + '/' + patchNum;
      });
    },

    _computeTitleText: function(buildResults) {
      return (buildResults.length === 0 ? 'No ' : '') + 'Tryjobs';
    },

    _computeExpBuildsButtonHidden: function(expBuildResults) {
      return !expBuildResults || expBuildResults.length === 0;
    },

    _computeExpBuildsButtonText: function(showExpBuilds) {
      return (showExpBuilds ? 'Hide' : 'Show') + ' experimental tryjobs';
    },

    _toggleExpBuilds: function(e) {
      e.preventDefault();
      this._showExpBuilds = !this._showExpBuilds;
    },

    _computeChooseTryJobsHidden(buckets, loggedIn) {
      return buckets == null || buckets.length === 0 || !loggedIn;
    },

    _handleChooseTryJobsTap: function(e) {
      e.preventDefault();
      this.$.tryJobsPicker.open();
    },

    _handleChooseTryJobsClose: function(e) {
      e.preventDefault();
      this.$.tryJobsPicker.close();
    },

    _computePatchsetDescriptor: function(validPatchNums) {
      if (!validPatchNums) {
        return "";
      } else if (validPatchNums.length === 1) {
        return 'Showing jobs from patch set ' + validPatchNums[0] + ', ';
      } else {
        return 'Showing jobs from patch sets ' + Math.min(...validPatchNums) + '-' + Math.max(...validPatchNums) + ', ';
      }
    },

    _getBuilder: function(build) {
      for (let i = 0; i < build.tags.length; i++) {
        if (build.tags[i].startsWith(BUILDER_TAG_PREFIX)) {
          return build.tags[i].substr(BUILDER_TAG_PREFIX.length);
        }
      }
      return 'NO BUILDER TAG';
    },

    _getBuildRunClass: function(build) {
      if (build.status === BuildStatus.STARTED) {
        return 'started';
      }
      if (build.status === BuildStatus.COMPLETED) {
        if (build.result === BuildResult.SUCCESS) {
          return 'success';
        }
        if (build.result === BuildResult.FAILURE) {
          if (build.failure_reason === BuildFailureReason.BUILD_FAILURE) {
            return 'failure';
          }
          return 'infraFailure';
        }
        if (build.result === BuildResult.CANCELED) {
          return 'canceled';
        }
      }
      return '';
    },

    _getBuildIcon: function(build) {
      let iconMap = {
        'started': '\u29D6',
        'success': '\u2713',
        'failure': '\u2717',
        'infraFailure': '\u26A0',
        'canceled': '\u25BD',
        '': ''
      };
      return iconMap[this._getBuildRunClass(build)];
    },
  });
})();
