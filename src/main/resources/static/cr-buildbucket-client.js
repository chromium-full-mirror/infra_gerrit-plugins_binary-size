// Copyright 2017 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

  const EMAIL_SCOPE = 'email';

  // Shared state keys.
  const OAUTH_CLIENT_ID = 'oauth_client_id';
  const OAUTH_CONFIGURED = 'oauth_configured';
  const OAUTH_EMAIL = 'oauth_email';
  const OAUTH_TOKEN = 'oauth_token';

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

      _sharedAuthState: {
        type: Object,
        value: {  // Intentional to share the object across instances.
          OAUTH_CLIENT_ID: null,
          OAUTH_CONFIGURED: false,
          OAUTH_EMAIL: null,
          OAUTH_TOKEN: null,
        },
      },
    },

    /**
     * Fetch and store a new OAuth token if necessary.
     *
     * @return {Promise} Resolves when finished.
     */
    getOAuthToken() {
      if (this._oauthTokenIsValid(this._sharedAuthState[OAUTH_TOKEN])) {
        return Promise.resolve();
      }

      return this._configureOAuthLibrary().then(() => {
        return this._refreshToken().then((token) => {
          this._sharedAuthState[OAUTH_TOKEN] = token;
          this.fire('auth-change', {loggedIn: this._oauthTokenIsValid(token)});
        }).catch((err) => {
          this.fire('auth-change', {loggedIn: false});
        });
      });
    },

    /**
     * Fetch the config object for this project.
     *
     * @param {string} projectName Gerrit project name.
     * @param {string} pluginName Plugin name.
     * @return {Promise} Resolves to the fetched config object.
     */
    getConfig(projectName, pluginName) {
      const configURL = '/projects/' + encodeURIComponent(projectName) + '/' +
          encodeURIComponent(pluginName) + '~config';
      const opts = {credentials: 'same-origin'};
      return fetch(configURL, opts).then((response) => {
        if (!response.ok) {
          console.error(
              'Failed to fetch project config at', configURL,
              '- got status text:', response.statusText);
          return {};
        }

        return this._getResponseObject(response);
      });
    },

    /**
     * Fetch a list of builds from the Buildbucket server.
     *
     * @param {string[]} buildTags Tags used to query the Buildbucket service.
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
          '/search' +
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
      return fetch(this.baseUrl + '/builds/batch', {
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

    _isSignedIn() {
      // TODO(andybons): Use Gerrit.isSignedIn() once it's available.
      return document.cookie.indexOf('XSRF_TOKEN=') !== -1;
    },

    _getSharedAccessToken() {
      const token = this._sharedAuthState[OAUTH_TOKEN];
      if (!token) { return null; }
      return token['access_token'];
    },

    /**
     * Use the gapi library to configure OAuth if necessary.
     *
     * This involves fetching the OAuth config from Gerrit, then loading the
     * gapi.auth library and initialize it. When completed, the state of this
     * element is updated.
     *
     * Note: the gapi library shares state between clients, so if this library
     * is used by another plugin, there may be unexpected results.
     *
     * @return {Promise} Resolves upon completion.
     */
    _configureOAuthLibrary() {
      return this.plugin.restApi().getLoggedIn().then((loggedIn) => {
        // No need to configure OAuth if no user is logged in, or if it's
        // already configured.
        if (!loggedIn || this._sharedAuthState[OAUTH_CONFIGURED]) {
          return Promise.resolve();
        }

        return new Promise((resolve) => {
          gapi.load('config_min', resolve);
        }).then(() => {
          return this._getOAuthConfig();
        }).then((config) => {
          if (config.hasOwnProperty('auth_url') && config['auth_url']) {
            gapi.config.update('oauth-flow/authUrl', config['auth_url']);
          }
          if (config.hasOwnProperty('proxy_url') && config['proxy_url']) {
            gapi.config.update('oauth-flow/proxyUrl', config['proxy_url']);
          }
          this._sharedAuthState[OAUTH_CLIENT_ID] = config['client_id'];
          this._sharedAuthState[OAUTH_EMAIL] = config['email'];

          return new Promise((resolve) => {
            // Loading auth has a side-effect. The URLs should be set before
            // loading it.
            gapi.load('auth', () => { gapi.auth.init(resolve); });
          });
        }).then(() => {
          this._sharedAuthState[OAUTH_CONFIGURED] = true;
        }).catch(() => {
          this._sharedAuthState[OAUTH_CONFIGURED] = false;
        });
      });
    },

    /**
     * Request OAuth config info from the Gerrit REST API.
     *
     * @return {Promise} Resolves to a token object.
     */
    _getOAuthConfig() {
      const authConfigURL = '/accounts/self/oauthconfig';
      const opts = {
        headers: new Headers({'Accept': 'application/json'}),
        credentials: 'same-origin',
      };
      return fetch(authConfigURL, opts).then((response) => {
        if (!response.ok) {
          console.error(
              'Failed to fetch auth config at', authConfigURL,
              '- got status text:', response.statusText);
          if (response.body && response.body.then) {
            return response.body.then((text) => {
              return Promise.reject(text);
            });
          }
          return Promise.reject(response.statusText);
        }
        return this._getResponseObject(response);
      });
    },

    /**
     * Validate the given token object.
     *
     * @param {Object} token A token object, see https://goo.gl/HZH4Nq.
     * @return {boolean} True if valid.
     */
    _oauthTokenIsValid(token) {
      if (!token) { return false; }
      if (!token['access_token'] || !token['expires_at']) { return false; }

      const expiration = new Date(parseInt(token['expires_at'], 10) * 1000);
      if (Date.now() >= expiration) { return false; }

      return true;
    },

    /**
     * Request a new OAuth token using gapi.
     *
     * This requires gapi.auth to be configured first with
     * _configureOAuthLibrary().
     *
     * @return {Promise} Resolves to a token object.
     */
    _refreshToken() {
      const opts = {
        client_id: this._sharedAuthState[OAUTH_CLIENT_ID],
        immediate: true,
        scope: EMAIL_SCOPE,
        login_hint: this._sharedAuthState[OAUTH_EMAIL],
      };
      return new Promise((resolve, reject) => {
        gapi.auth.authorize(opts, (token) => {
          if (!token) {
            reject('No token returned');
          } else if (token['error']) {
            reject(token['error']);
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
