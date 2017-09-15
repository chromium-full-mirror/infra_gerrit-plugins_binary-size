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
      /**
       * if true, group LUCI builds separately from non-LUCI builds.
       * LUCI build groups are indicated by a "LUCI" chip.
       */
      groupLuci: {
        type: Boolean,
        value: false
      },
    },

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
     * @param {!Array<!Build>} builds an Array of Buildbucket Build objects.
     *    Schema:
     *    https://chromium.googlesource.com/infra/infra/+/master/appengine/cr-buildbucket/doc/index.md#Build
     * @param {?boolean} groupLuci if true, group LUCI builds separately from
     *    non-LUCI builds.
     * @return {!Array<{builder: string,
     *                  isLuci: ?boolean,
     *                  builds: !Array<!Build>}>}
     *    Returns a list of groups. If groupLuci is true, isLuci indicates
     *    whether builds are LUCI builds. Otherwise, isLuci is null.
     *
     * The group key is (builder, isLuci) tuple,
     * Caution: this means that if there are multiple builds in the same
     * builder, but different buckets that are both LUCI or non-LUCI, they will
     * be grouped together.
     * It is not a problem in practice.
     */
    groupBuilds: function(builds, groupLuci) {
      if (!builds || builds.length == 0) {
        return [];
      }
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

      var groupList = Object.keys(groups).sort().map(k => groups[k]);
      // Build order is deterministic and results are always ordered
      // newest-to-oldest. Reverse the order.
      groupList.forEach(g => g.builds.reverse())
      return groupList;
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
    },

    _getBuildIcon: function(build) {
      let iconMap = {
        'started': '\u29D6',
        'success': '\u2713',
        'failure': '\u2717',
        'infra-failure': '\u26A0',
        'canceled': '\u25BD',
        '': ''
      };
      return iconMap[this._getBuildRunClass(build)];
    }
  });
})();
