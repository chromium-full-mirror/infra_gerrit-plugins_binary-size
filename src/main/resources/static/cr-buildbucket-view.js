(function() {
  'use strict';

  var BUILDER_TAG_PREFIX = 'builder:';

  var BuildStatus = {
    COMPLETED: 'COMPLETED',
    STARTED: 'STARTED',
  };

  var BuildResult = {
    CANCELED: 'CANCELED',
    FAILURE: 'FAILURE',
    SUCCESS: 'SUCCESS',
  };

  var BuildFailureReason = {
    BUILD_FAILURE: 'BUILD_FAILURE',
  };

  Polymer({
    is: 'cr-buildbucket-view',

    properties: {
      baseURL: String,
      pluginContext: Object,
      projectName: String,
      changeNum: Number,
      patchNum: Number,

      _buckets: Array,
      _buildResults: Array,
      _expBuildResults: {
        type: Array,
        value: function() { return []; },
      },
      _buildTag: {
        type: String,
        computed: '_computeBuildTag(changeNum, patchNum)',
      },
      _loading: {
        type: Boolean,
        value: false,
      },
      _showExpBuilds: {
        type: Boolean,
        value: false,
      },
    },

    reload: function() {
      this._getBuildResults().then(function(allBuilds) {
        var builds = [];
        var experimentalBuilds = [];
        allBuilds.forEach(function(b) {
          var params = JSON.parse(b.parameters_json);
          if (params.properties.category === 'cq_experimental') {
            experimentalBuilds.push(b);
          } else {
            builds.push(b);
          }
        });
        this._buildResults = this._groupByBuilderTag(builds);
        this._expBuildResults = this._groupByBuilderTag(experimentalBuilds);
      }.bind(this));

      // TODO(andybons): Enable once auth is implemented.
      return;
      this._getBucketList(this.projectName,
          this.pluginContext.getPluginName()).then(function(buckets) {
        this._buckets = buckets;
      }.bind(this));
    },

    _groupByBuilderTag: function(builds) {
      var result = [];
      var builderTagToBuilds = {};
      for (var i = 0; i < builds.length; i++) {
        var build = builds[i];
        for (var j = 0; j < build.tags.length; j++) {
          var tag = build.tags[j];
          if (tag.indexOf(BUILDER_TAG_PREFIX) === 0) {
            builderTagToBuilds[tag] =
                (builderTagToBuilds[tag] || []).concat([build]);
            break;
          }
        }
      }
      var keys = Object.keys(builderTagToBuilds).sort();
      for (var i = 0; i < keys.length; i++) {
        result.push(builderTagToBuilds[keys[i]]);
      }
      return result;
    },

    _computeBuildTag: function(changeNum, patchNum) {
      // TODO(andybons): The hostname for buildbucket should be in a config.
      return 'buildset:patch/gerrit/chromium-review.googlesource.com/' +
          changeNum + '/' + patchNum;
    },

    _computeExpBuildsButtonText: function(showExpBuilds) {
      return (showExpBuilds ? 'Hide' : 'Show') + ' experimental tryjobs';
    },

    _computeExpBuildsHidden: function(loading, showExpBuilds) {
      return loading || !showExpBuilds;
    },

    _computeExpBuildsButtonHidden: function(loading, expBuildResults) {
      return loading || !expBuildResults || expBuildResults.length === 0;
    },

    _toggleExpBuilds: function(e) {
      e.preventDefault();
      this._showExpBuilds = !this._showExpBuilds;
    },

    _getBuilder: function(build) {
      for (var i = 0; i < build.tags.length; i++) {
        if (build.tags[i].startsWith(BUILDER_TAG_PREFIX)) {
          return build.tags[i].substr(BUILDER_TAG_PREFIX.length);
        }
      }
      return 'NO BUILDER TAG';
    },

    _getBuildRunClass: function(build) {
      var classes = [];
      if (build.status === BuildStatus.STARTED) {
        classes.push('started');
      } else if (build.status === BuildStatus.COMPLETED) {
        if (build.result === BuildResult.SUCCESS) {
          classes.push('success');
        } else if (build.result === BuildResult.FAILURE) {
          if (build.failure_reason === BuildFailureReason.BUILD_FAILURE) {
            classes.push('failure');
          } else {
            classes.push('infraFailure');
          }
        } else if (build.result === BuildResult.CANCELED) {
          classes.push('canceled');
        }
      }
      return classes.join(' ');
    },

    _getBuildResults: function() {
      this._loading = true;
      var buildFields = [
        'failure_reason',
        'id',
        'parameters_json',
        'result',
        'status',
        'tags',
        'url',
      ];
      var buildURL = this.baseURL +
          '/search' +
          '?max_builds=500' +
          '&fields=builds(' + encodeURIComponent(buildFields.join(',')) + ')' +
          '&tag=' + encodeURIComponent(this._buildTag);
      return fetch(buildURL).then(function(response) {
        this._loading = false;
        if (!response.ok) {
          console.error(response.statusText);
          response.body.then(function(text) { console.error(text); });
          return [];
        }
        return response.json().then(function(obj) { return obj.builds || []; });
      }.bind(this)).catch(function(err) {
        this._loading = false;
        console.error(err.message);
        return [];
      }.bind(this));
    },

    _getBucketList: function(projectName, pluginName) {
      var bucketsURL = '/projects/' + encodeURIComponent(projectName) + '/' +
          encodeURIComponent(pluginName) + '~list';
      var opts = {credentials: 'same-origin'};
      return fetch(bucketsURL, opts).then(function(response) {
        if (!response.ok) {
          console.error(response.statusText);
          return [];
        }

        return this._getResponseObject(response).then(function(response) {
          return response.buckets;
        });
      }.bind(this));
    },

    _getResponseObject: function(response) {
      var JSON_PREFIX = ')]}\'';
      return response.text().then(function(text) {
        return JSON.parse(text.substring(JSON_PREFIX.length));
      });
    },
  });
})();
