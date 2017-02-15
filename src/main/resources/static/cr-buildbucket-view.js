// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

  var BUILDER_TAG_PREFIX = 'builder:';
  var DEFAULT_UPDATE_INTERVAL_MS = 1000 * 5;
  var MAX_UPDATE_INTERVAL_MS = 1000 * 60 * 5;

  var BuildStatus = {
    COMPLETED: 'COMPLETED',
    SCHEDULED: 'SCHEDULED',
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
      baseUrl: String,
      pluginContext: Object,
      projectName: String,
      change: Object,
      revision: Object,

      _validPatchNums: {
        type: Array,
        computed: '_computeValidPatchNums(change, revision._number)',
      },
      _buckets: {
        type: Array,
        value: function() { return []; },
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
      _lastUpdate: String,
      _oauthToken: String,
      _oauthClientID: String,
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
    },

    reload: function() {
      this._loading = true;
      window.clearTimeout(this._updateTimeoutID);

      var pluginName = this.pluginContext.getPluginName();
      var project = this.change.project;
      var promises = [];

      promises.push(this._getConfig(project, pluginName).then(
          function(config) { this._pluginConfig = config; }.bind(this)));

      promises.push(this._getBucketList(project, pluginName).then(
          function(buckets) { this._buckets = buckets; }.bind(this)));

      return Promise.all(promises).then(function() {
        this._getOAuthToken().then(function() {
          this._refreshBuildResults().then(function() {
            this._loading = false;
          }.bind(this));
        }.bind(this));
      }.bind(this));
    },

    _refreshBuildResults: function() {
      return this._getBuildResults().then(function(allBuilds) {
        var builds = [];
        var experimentalBuilds = [];
        allBuilds.forEach(function(b) {
          var params = {};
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
      }.bind(this)).catch(function() {
        this._updateIntervalMs = Math.min(MAX_UPDATE_INTERVAL_MS,
            (1 + Math.random()) * this._updateIntervalMs * 2);
      }.bind(this)).then(function() {
        this._updateTimeoutID =
            window.setTimeout(this._updateTimerFired.bind(this),
                this._updateIntervalMs);
      }.bind(this));
    },

    _getBuildResults: function() {
      var buildFields = [
        'failure_reason',
        'id',
        'parameters_json',
        'result',
        'status',
        'tags',
        'url',
      ];
      var buildURLPart = this.baseUrl +
          '/search' +
          '?max_builds=500' +
          '&fields=builds(' + encodeURIComponent(buildFields.join(',')) + ')' +
          '&tag=';

      var headers = new Headers();
      if (this._oauthToken) {
        headers.set('Authorization', 'Bearer ' + this._oauthToken);
      }
      var opts = {headers: headers};
      var promises = [];
      for (var i = 0; i < this._buildTags.length; i++) {
        promises.push(fetch(
          buildURLPart + encodeURIComponent(this._buildTags[i]), opts
        ).then(function(response) {
          if (!response.ok) {
            console.error(response.statusText);
            if (response.body && response.body.then) {
              return response.body.then(function(text) {
                return Promise.reject(text);
              });
            }
            return Promise.reject(response.statusText);
          }
          return response.json();
        }));
      }
      return Promise.all(promises).then(function(responses) {
        var builds = [];
        for (var i = 0; i < responses.length; i++) {
          builds = builds.concat(responses[i].builds || []);
        }
        return builds;
      });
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
      for (var tag in builderTagToBuilds) {
        // Build order is deterministic and results are always ordered
        // newest-first.
        builderTagToBuilds[tag].reverse();
      }
      var keys = Object.keys(builderTagToBuilds).sort();
      for (var i = 0; i < keys.length; i++) {
        result.push(builderTagToBuilds[keys[i]]);
      }
      return result;
    },

    _computeValidPatchNums: function(change, patchNum) {
      var validKinds = ['TRIVIAL_REBASE', 'NO_CHANGE', 'NO_CODE_CHANGE'];
      var revisions = [];
      for (var revision in change.revisions) {
        if (!change.revisions.hasOwnProperty(revision)) { continue; }
        revisions.push(change.revisions[revision]);
      }
      revisions.sort(function(a, b) {
        // Reverse sort.
        return b._number - a._number;
      });
      var patchNums = [];
      for (var i = 0; i < revisions.length; i++) {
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
      return validPatchNums.map(function(patchNum) {
        return 'buildset:patch/gerrit/' + config.gerrit_host + '/' +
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

    _computeChooseTryJobsHidden(buckets, oauthToken) {
      return buckets.length === 0 || !oauthToken;
    },

    _handleChooseTryJobsTap: function(e) {
      e.preventDefault();
      this.$.tryJobsPicker.open();
    },

    _handleChooseTryJobsClose: function(e) {
      e.preventDefault();
      this.$.tryJobsPicker.close();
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

    _getOAuthToken: function() {
      if (this._oauthToken) {
        return Promise.resolve(true);
      }

      return this._configureOAuthLibrary().then(function() {
        return gapi.auth.authorize({
          client_id: this._oauthClientID,
          immediate: true,
          scope: 'email',
          login_hint: this._email,
        });
      }.bind(this)).then(function(token) {
        this._oauthToken = token['access_token'];
      }.bind(this)).catch(function() {
        this._oauthToken = null;
      }.bind(this));
    },

    _configureOAuthLibrary: function() {
      return new Promise(function(resolve, reject) {
        // gapi.config is available in 'config_min', not 'config'.
        gapi.load('config_min', resolve, reject);
      }).then(function() {
        return this._getOAuthConfig();
      }.bind(this)).then(function(config) {
        if (config.hasOwnProperty('auth_url') && config['auth_url']) {
          gapi.config.update('oauth-flow/authUrl', config['auth_url']);
        }
        if (config.hasOwnProperty('proxy_url') && config['proxy_url']) {
          gapi.config.update('oauth-flow/proxyUrl', config['proxy_url']);
        }
        this._oauthClientID = config['client_id'];
        this._email = config['email'];
        return new Promise(function(resolve, reject) {
          // Loading auth has a side-effect. The URLs should be set before
          // loading it.
          gapi.load('auth', function() {
            gapi.auth.init(resolve);
          }, reject);
        });
      }.bind(this));
    },

    _getOAuthConfig: function() {
      var authConfigURL = '/accounts/self/oauthconfig';
      var opts = {
        headers: new Headers({'Accept': 'application/json'}),
        credentials: 'same-origin',
      };
      return fetch(authConfigURL, opts).then(function(response) {
        if (!response.ok) {
          console.error(response.statusText);
          if (response.body && response.body.then) {
            return response.body.then(function(text) {
              return Promise.reject(text);
            });
          }
          return Promise.reject(response.statusText);
        }
        return this._getResponseObject(response);
      }.bind(this));
    },

    _getConfig: function(projectName, pluginName) {
      var configURL = '/projects/' + encodeURIComponent(projectName) + '/' +
          encodeURIComponent(pluginName) + '~config';
      var opts = {credentials: 'same-origin'};
      return fetch(configURL, opts).then(function(response) {
        if (!response.ok) {
          console.error(response.statusText);
          return {};
        }

        return this._getResponseObject(response);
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
