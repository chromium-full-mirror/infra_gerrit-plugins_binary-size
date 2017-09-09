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
      }
    },

    groupBuilds: function(builds) {
      const BUILDER_TAG_PREFIX = 'builder:';
      let map = {};
      builds.forEach(build => {
        let key = null;
        for (let i = 0; i < build.tags.length; i++) {
          let tag = build.tags[i];
          if (tag.indexOf(BUILDER_TAG_PREFIX) === 0) {
            let builder = tag.slice(BUILDER_TAG_PREFIX.length);
            // TODO(nodir): group by bucket too.
            key = builder;
            break;
          }
        }

        if (!key) {
          return;
        }

        let group = map[key];
        if (!group) {
          group = { key: key, builds: [] };
          map[key] = group;
        }
        group.builds.push(build);
      });

      return Object.keys(map).sort().map(k => map[k]);
    },

    _getBuildRunClass: function(build) {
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
    },
  });
})();
