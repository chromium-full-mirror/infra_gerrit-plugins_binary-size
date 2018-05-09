// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

  const DEFAULT_UPDATE_INTERVAL_MS = 1000 * 5;
  const BUILDBUCKET_URL = 'https://cr-buildbucket.appspot.com';

  const MAX_UPDATE_INTERVAL_MS = 1000 * 60 * 5;

  const BuildStatus = {
    COMPLETED: 'COMPLETED',
    SCHEDULED: 'SCHEDULED',
    STARTED: 'STARTED',
  };

  const BuildResult = {
    CANCELED: 'CANCELED',
    FAILURE: 'FAILURE',
    SUCCESS: 'SUCCESS',
  };

  const BuildFailureReason = {
    BUILD_FAILURE: 'BUILD_FAILURE',
  };

  Polymer({
    is: 'binary-size-view',

    properties: {
      baseUrl: {
        type: String,
        value: BUILDBUCKET_URL,
      },
      plugin: Object,
      projectName: String,
      change: Object,
      revision: Object,

      _validPatchNums: {
        type: Array,
        // TODO(nodir): dedup change._number and revision._number.
        computed: '_computeValidPatchNums(change, revision._number)',
      },
      _pluginConfig: Object,
      _builds: {
        type: Array,
        value() { return []; },
      },
      _buildTags: {
        type: Array,
        computed: '_computeBuildTags(_pluginConfig, change._number, ' +
            '_validPatchNums)',
        observer: '_refreshBuilds',
      },
      _lastUpdate: String,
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

    attached() {
      this.listen(document, 'visibilitychange', '_handleVisibilityChange');
      if (!this.change) {
        console.warn('element attached without change property set.');
        return;
      }
      this.reload();
    },

    detached() {
      this._clearUpdateTimeout();
    },

    _clearUpdateTimeout() {
      if (this._updateTimeoutID) {
        window.clearTimeout(this._updateTimeoutID);
        this._updateTimeoutID = null;
      }
    },

    /**
     * Reset the state of the element and fetch and display builds.
     *
     * @return {Promise} Resolves upon completion.
     */
    async reload() {
      const pluginName = this.plugin.getPluginName();
      const project = this.change.project;

      this._pluginConfig = await this.$.client.getConfig(project, pluginName);
      if (!this._pluginConfig) {
        console.log('binary-size plugin not configured for this project.');
        return;
      }

      await this._refreshBuilds();
    },

    _displayed(buckets, builds) {
      return (buckets && buckets.length > 0)
        || (builds && builds.length > 0);
    },

    /**
     * Fetch builds from Buildbucket, update view, and reset the timeout.
     *
     * @return {Promise} Resolves upon completion.
     */
    async _refreshBuilds() {
      // These are the build fields that we actually need.
      const buildFields = [
        'bucket',
        'failure_reason',
        'id',
        'parameters_json',
        'result',
        'status',
        'tags',
        'url',
      ];
      const buildSearchFields = `builds(${buildFields.join(',')})`;

      if (this._buildTags.length == 0) {
        this._updateBuilds([]);
        return;
      }

      try {
        await this.$.client.getOAuthToken();
        // Send a request for each build tag.
        const buildArrays = await Promise.all(
            this._buildTags.map((tag) => this.$.client.searchBuilds({
              max_builds: 500,
              // Request a partial response.
              fields: buildSearchFields,
              tag,
            }))
        );

        // Concatenate builds in all responses.
        // Assume that the builds in the response for each tag entry in
        // this._buildTags are mutually exclusive, because each tag
        // represents one patchset of the CL.
        const allBuilds = Array.prototype.concat.apply([], buildArrays);
        allBuilds.sort((a, b) => this.$.client.compareIds(a.id, b.id));
        this._updateBuilds(allBuilds);
      } catch (err) {
        this._updateIntervalMs = Math.min(MAX_UPDATE_INTERVAL_MS,
            (1 + Math.random()) * this._updateIntervalMs * 2);
        console.warn('Buildbucket search failed', err);
      }

      this._clearUpdateTimeout();
      this._updateTimeoutID = window.setTimeout(
          this._updateTimerFired.bind(this), this._updateIntervalMs);
    },

    /**
     * Update element state based on the given fetched builds.
     *
     * @param {Object[]} allBuilds Array of fetched build objects.
     */
    _updateBuilds(allBuilds) {
      const builds = [];
      allBuilds.forEach((b) => {
        let params = {};
        try {
          params = JSON.parse(b.parameters_json);
        } catch (e) {
          console.error(e);
        }
        builds.push(b);
      });
      this._updateIntervalMs = DEFAULT_UPDATE_INTERVAL_MS;
      this._lastUpdate = new Date().toLocaleTimeString();
      this._builds = builds;
    },

    _handleVisibilityChange(e) {
      if (!document.hidden && this._needsUpdate) {
        this._refreshBuilds();
        this._needsUpdate = false;
      }
    },

    _updateTimerFired() {
      if (document.hidden) {
        this._needsUpdate = true;
        return;
      }
      this._refreshBuilds();
    },

    /**
     * List numbers of patchsets (revisions) that are applicable.
     *
     * The reason why this is not just the current patchset number is because
     * there may have been a succession of "trivial" changes before the current
     * patchset.
     *
     * @param {Object} change A Gerrit ChangeInfo object.
     * @param {number} patchNum Revision number of currently displayed patch.
     * @return {number[]} Revision numbers for the displayed builds.
     */
    _computeValidPatchNums(change, patchNum) {
      const validKinds = ['TRIVIAL_REBASE', 'NO_CHANGE', 'NO_CODE_CHANGE'];
      const revisions = [];
      for (const revision in change.revisions) {
        if (!change.revisions.hasOwnProperty(revision)) { continue; }
        revisions.push(change.revisions[revision]);
      }
      revisions.sort((a, b) => {
        // Reverse sort.
        return b._number - a._number;
      });
      const patchNums = [];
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

    /**
     * Construct a list of build tags used to query Buildbucket.
     *
     * @param {Object} config The config object for this project.
     * @param {number} changeNum The legacy numeric ID of the change.
     * @param {number[]} validPatchNums Patchset numbers to fetch builds for.
     * @return {string[]} Build tags to use to query Buildbucket.
     */
    _computeBuildTags(config, changeNum, validPatchNums) {
      if (!config) {
        return [];
      }
      return validPatchNums.map((patchNum) => {
        return 'buildset:patch/gerrit/' + config.gerritHost + '/' +
            changeNum + '/' + patchNum;
      });
    },

    _computeTitleText(builds) {
      return (builds.length === 0 ? 'No ' : '') + 'Tryjobs';
    },

    /**
     * Construct a description string for the given patchset numbers.
     *
     * @param {number[]} validPatchNums List of patchset numbers.
     * @return {string} A description to show in the UI.
     * */
    _computePatchsetDescriptor(validPatchNums) {
      if (!validPatchNums) {
        return '';
      } else if (validPatchNums.length === 1) {
        return 'Showing jobs from patch set ' + validPatchNums[0] + ', ';
      } else {
        return 'Showing jobs from patch sets ' + Math.min(...validPatchNums) +
              '-' + Math.max(...validPatchNums) + ', ';
      }
    },

    /**
     * Extract the builder name from a Build object.
     *
     * Schema for Build objects: https://goo.gl/3C662A
     *
     * @param {Build} build A build.
     * @return {?string} The builder name string, null if not found.
     */
    getBuilder(build) {
      const TAG_PREFIX = 'builder:';
      for (let i = 0; i < build.tags.length; i++) {
        const tag = build.tags[i];
        if (tag.startsWith(TAG_PREFIX)) {
          return tag.slice(TAG_PREFIX.length);
        }
      }
      return null;
    },

    /**
     * Group builds for display.
     *
     * Each group in the returned list has a list of builds for a particular
     * builder. Note that this means that if there are
     * multiple builds in the same builder but different buckets that are all
     * LUCI or all non-LUCI, they will be grouped together.
     *
     * @param {Build[]} builds Build objects.
     * @return {{builder: string, builds: Build[]}[]}
     *     A list of group objects, sorted by builder, each of
     *     which contains a list of builds in the group.
     */
    groupBuilds(builds) {
      if (!builds || builds.length == 0) {
        return [];
      }

      // Build order is deterministic and results are always ordered
      // newest-to-oldest. Reverse the order.
      builds = builds.slice();
      builds.reverse();

      const groups = {};
      builds.forEach(build => {
        const builder = this.getBuilder(build);
        if (!builder) {
          // Ignore the build. We cannot display it.
          return;
        }
        let group = groups[builder];
        if (!group) {
          group = {
            builder,
            builds: [],
          };
          groups[builder] = group;
        }
        group.builds.push(build);
      });

      return Object.keys(groups).sort().map(k => groups[k]);
    },

    _getBuildClass(build) {
      switch (build.status) {
        case BuildStatus.SCHEDULED:
          return 'scheduled';

        case BuildStatus.STARTED:
          return 'started';

        case BuildStatus.COMPLETED:
          switch (build.result) {
            case BuildResult.SUCCESS:
              return 'success';
            case BuildResult.FAILURE:
              if (build.failure_reason === BuildFailureReason.BUILD_FAILURE) {
                return 'failure';
              }
              return 'infra-failure';
            case BuildResult.CANCELED:
              return 'canceled';
          }
      }
      return '';
    },
  });
})();
