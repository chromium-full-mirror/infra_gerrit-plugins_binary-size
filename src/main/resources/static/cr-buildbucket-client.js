// Copyright 2017 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

  const EMAIL_SCOPE = 'email';

  Polymer({
    is: 'cr-buildbucket-client',

    /**
     * Fired when the auth state changes.
     *
     * @event auth-change
     * @param {boolean} loggedIn Whether the OAuth flow successfully completed.
     */

    properties: {
      baseUrl: String,
      plugin: Object,

      _oauthClientId: String,
      _oauthConfigured: Boolean,
      _oauthEmail: String,
      _oauthToken: Object,
    },

    /**
     * Fetch and store a new OAuth token if necessary.
     *
     * @return {Promise} Resolves when finished.
     */
    getOAuthToken() {
      if (this._oauthTokenIsValid(this._oauthToken)) {
        return Promise.resolve();
      }

      return this._configureOAuthLibrary().then(() => {
        return this._refreshToken().then((token) => {
          this._oauthToken = token;
          this.fire('auth-change', {loggedIn: this._oauthTokenIsValid(token)});
        }).catch((err) => {
          console.warn('Failed to get refresh token; error:', err);
          this.fire('auth-change', {loggedIn: false});
        });
      });
    },

    /**
     * Fetch the config object for this project.
     *
     * @param {string} project Gerrit project name.
     * @param {string} plugin Plugin name.
     * @return {Promise} Resolves to the fetched config object.
     */
    getConfig(project, plugin) {
      return this.plugin.restApi().get(
          `/projects/${encodeURIComponent(project)}/` +
          `${encodeURIComponent(plugin)}~config`);
    },

    /**
     * Fetch a list of builds from the Buildbucket server.
     *
     * @param {string[]} buildTags Tags used to query the Buildbucket service.
     * Returned builds will have any of the tags, not necessarily all of them.
     * @return {Promise} Resolves to an object with a "builds" property.
     */
    getBuilds(buildTags) {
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
      const baseBuildUrl = this.baseUrl +
          '/_ah/api/buildbucket/v1/search' +
          '?max_builds=500' +
          '&fields=builds(' + encodeURIComponent(buildFields.join(',')) + ')' +
          '&tag=';

      const promises = [];
      for (let i = 0; i < buildTags.length; i++) {
        promises.push(this._fetchWithTags(baseBuildUrl, buildTags[i]));
      }
      return Promise.all(promises).then((responses) => {
        return responses.reduce((acc, val) => acc.concat(val.builds || []), []);
      });
    },

    /**
     * Send a request to trigger builds.
     *
     * @param {Object} payload An object listing builders to trigger.
     * @return {Promise} Resolves to a Response object.
     */
    sendTriggerBuildRequest(payload) {
      const headers = new Headers({
        'Authorization': 'Bearer ' + this._getSharedAccessToken(),
        'Content-Type': 'application/json',
      });
      return fetch(this.baseUrl + '/_ah/api/buildbucket/v1/builds/batch', {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload),
      });
    },

    /**
     * Fetch builds from Buildbucket with the given tag.
     *
     * @param {string} baseBuildUrl URL fragment without tag string.
     * @param {string} buildTag Tag used to query Buildbucket for builds.
     * @return {Promise} Resolves to an object with the property "builds".
     */
    _fetchWithTags(baseBuildUrl, buildTag) {
      const url = baseBuildUrl + encodeURIComponent(buildTag);
      const headers = new Headers();
      const accessToken = this._getSharedAccessToken();
      if (accessToken) {
        headers.set('Authorization', 'Bearer ' + accessToken);
      } else {
        console.log(`Making request with no bearer token to: ${url}`);
      }
      const opts = {headers};
      return fetch(url, opts).then((response) => {
        if (!response.ok) {
          console.error(
              'Failed to fetch build tag at', url,
              '- got status text:', response.statusText);
          if (response.body && response.body.then) {
            return response.body.then((text) => {
              return Promise.reject(text);
            });
          }
          return Promise.reject(response.statusText);
        }
        return response.json();
      });
    },

    _getSharedAccessToken() {
      if (!this._oauthToken) {
        return null;
      }
      return this._oauthToken.access_token;
    },

    /**
     * Use the gapi library to configure OAuth if necessary.
     *
     * This involves fetching the OAuth config from Gerrit, then loading the
     * gapi.auth library and initializing it. When completed, the state of this
     * element is updated.
     *
     * TODO(qyearsley): use gapi.auth2, see https://crbug.com/826834.
     *
     * @return {Promise} Resolves upon completion.
     */
    _configureOAuthLibrary() {
      return this.plugin.restApi().getLoggedIn().then((loggedIn) => {
        // No need to configure OAuth if no user is logged in, or if it's
        // already configured.
        if (!loggedIn || this._oauthConfigured) {
          return Promise.resolve();
        }

        return new Promise((resolve) => {
          // The gapi library shares state between clients, so if this library
          // is used by another plugin, there may be unexpected results;
          // thus log a warning so that we can easily check if this happens.
          if (gapi.config && gapi.config.get()) {
            console.warn('gapi config loaded twice, gapi.config.get() =>',
                         gapi.config.get());
          }
          gapi.load('config_min', resolve);
        }).then(() => {
          return this._getOAuthConfig();
        }).then((config) => {
          if (config.hasOwnProperty('auth_url') && config.auth_url) {
            gapi.config.update('oauth-flow/authUrl', config.auth_url);
          }
          if (config.hasOwnProperty('proxy_url') && config.proxy_url) {
            gapi.config.update('oauth-flow/proxyUrl', config.proxy_url);
          }
          this._oauthClientId = config.client_id,
          this._oauthEmail = config.email;

          return new Promise((resolve) => {
            // Loading auth has a side-effect. The URLs should be set before
            // loading it.
            gapi.load('auth', () => { gapi.auth.init(resolve); });
          });
        }).then(() => {
          this._oauthConfigured = true;
        }).catch(() => {
          this._oauthConfigured = false;
        });
      });
    },

    /**
     * Request OAuth config info from the Gerrit REST API.
     *
     * @return {Promise} Resolves to a token object.
     */
    _getOAuthConfig() {
      return this.plugin.restApi().get('/accounts/self/oauthconfig');
    },

    /**
     * Validate the given token object.
     *
     * @param {Object} token A token object, see https://goo.gl/HZH4Nq.
     * @return {boolean} True if valid.
     */
    _oauthTokenIsValid(token) {
      if (!token) { return false; }
      if (!token.access_token || !token.expires_at) { return false; }

      const expiration = new Date(parseInt(token.expires_at, 10) * 1000);
      if (Date.now() >= expiration) { return false; }

      return true;
    },

    /**
     * Request a new OAuth token using gapi.
     *
     * This requires gapi.auth to be configured first with
     * _configureOAuthLibrary().
     *
     * @param {Number} timeoutMs Milliseconds before timeout,
     *     can be specified in unit tests.
     * @return {Promise} Resolves to a token object, or rejects
     *     if there was an error or no token, or a time-out.
     */
    _refreshToken(timeoutMs = 1000) {
      const opts = {
        client_id: this._oauthClientId,
        login_hint: this._oauthEmail,
        immediate: true,
        scope: EMAIL_SCOPE,
      };
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(reject, timeoutMs);
        gapi.auth.authorize(opts, (token) => {
          clearTimeout(timeout);
          if (!token) {
            reject('No token returned');
          } else if (token.error) {
            reject(token.error);
          } else {
            resolve(token);
          }
        });
      });
    },

    _getResponseObject(response) {
      const jsonPrefix = ')]}\'';
      return response.text().then((text) => {
        return JSON.parse(text.substring(jsonPrefix.length));
      });
    },
  });
})();
