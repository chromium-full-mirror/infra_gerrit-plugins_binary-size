// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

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
    is: 'cr-build-block',

    properties: {
      builds: {
        type: Array
      },
      // If true, LUCI builds are grouped separately from non-LUCI builds.
      // LUCI build groups are indicated by a "LUCI" chip.
      groupLuci: {
        type: Boolean,
        value: false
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
    getBuilder: function(build) {
      const TAG_PREFIX = 'builder:';
      for (let i = 0; i < build.tags.length; i++) {
        let tag = build.tags[i];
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
    groupBuilds: function(builds, groupLuci) {
      if (!builds || builds.length == 0) {
        return [];
      }

      // Build order is deterministic and results are always ordered
      // newest-to-oldest. Reverse the order.
      builds = builds.slice();
      builds.reverse();

      let groups = {};
      builds.forEach(build => {
        let builder = this.getBuilder(build);
        if (!builder) {
          // Ignore the build. We cannot display it.
          return;
        }
        let isLuci = null;
        if (groupLuci) {
          isLuci = build.bucket.startsWith('luci.');
        }
        let key = builder + ':' + isLuci;
        let group = groups[key];
        if (!group) {
          group = {
            builder: builder,
            isLuci: isLuci,
            builds: []
          };
          groups[key] = group;
        }
        group.builds.push(build);
      });

      return Object.keys(groups).sort().map(k => groups[k]);
    },

    _getBuildClass: function(build) {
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
    }
  });
})();
