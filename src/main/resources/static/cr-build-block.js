// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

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
    is: 'cr-build-block',

    properties: {
      builds: {
        type: Array,
      },
      // If true, LUCI builds are grouped separately from non-LUCI builds.
      // LUCI build groups are indicated by a "LUCI" chip.
      groupLuci: {
        type: Boolean,
        value: false,
      },
      builderTimes: {
        type: Object,
      },
      showTime: {
        type: Boolean,
        value: false,
      },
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
     * (builder, isLuci) combination. Note that this means that if there are
     * multiple builds in the same builder but different buckets that are all
     * LUCI or all non-LUCI, they will be grouped together.
     *
     * @param {Build[]} builds Build objects.
     * @param {boolean} groupLuci If true, group LUCI builds separately.
     * @return {{builder: string, isLuci: ?boolean, builds: Build[]}[]}
     *     A list of group objects, sortedy by builder and isLuci, each of
     *     which contains a list of builds in the group If groupLuci was given
     *     as true, then the isLuci property indicates whether builds are LUCI
     *     builds; otherwise isLuci is null.
     */
    groupBuilds(builds, groupLuci) {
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
        let isLuci = null;
        if (groupLuci) {
          isLuci = build.bucket.startsWith('luci.');
        }
        const key = builder + ':' + isLuci;
        let group = groups[key];
        if (!group) {
          group = {
            builder,
            isLuci,
            builds: [],
          };
          groups[key] = group;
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

    /**
     * For a given build, should progress be shown?
     *
     * @param {Object} build The build object from buildbucket.
     * @param {string} builder The name of the builder.
     * @returns {Boolean}
     */
    _showBuildProgress(build, builder, builderTimes) {
      return Boolean(build.status === BuildStatus.STARTED &&
        builderTimes &&
        builderTimes[builder]);
    },

    /**
     * Get build progress on a scale of 0 to 100.
     *
     * @param {Object} build The build object from buildbucket.
     * @param {string} builder The name of the builder.
     * @returns {Number}
     */
    _getBuildPercentage(build, builder, builderTimes) {
      if (!this._showBuildProgress(build, builder, builderTimes)) {
        return 0;
      }
      const averageDuration = builderTimes[builder];
      const duration = build.utcnow_ts - build.created_ts;
      const percent = Math.round(100 * duration / averageDuration);
      return Math.min(percent, 100);
    },

    /**
     * Get a human readable description of the build timing for this build.
     *
     * @param {Object} build The build object from buildbucket.
     * @param {string} builder The name of the builder.
     * @returns {string}
     */
    _getTimingDescription(build, builder, builderTimes) {
      if (!this._showBuildProgress(build, builder, builderTimes)) {
        return '';
      }

      const averageDuration = builderTimes[builder];
      const duration = build.utcnow_ts - build.created_ts;
      const percentage = Math.round(100 * duration / averageDuration);
      const eta = Math.round((averageDuration - duration) / 1e6);

      // Format a number of seconds into a human readable string.
      function formatSeconds(seconds) {
        if (seconds <= 60) {
          return `${seconds}s`;
        }

        // Left pad numbers with zeros to 2 digits.
        const leftPad = n => n.toString().padStart(2, '0');

        let minutes = Math.floor(seconds / 60);
        seconds %= 60;
        if (minutes < 60) {
          return `${minutes}:${leftPad(seconds)}`;
        } else {
          const hours = Math.floor(minutes / 60);
          minutes %= 60;
          return `${hours}:${leftPad(minutes)}:${leftPad(seconds)}`;
        }
      }

      if (duration > averageDuration) {
        return `${formatSeconds(-eta)} longer than average.`;
      } else {
        return `${percentage}%, estimated ${formatSeconds(eta)} remaining.`;
      }
    },
  });
})();
