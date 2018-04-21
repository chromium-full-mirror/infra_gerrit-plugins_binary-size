// Copyright 2017 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
(function() {
  'use strict';

  const EMAIL_SCOPE = 'email';

  Polymer({
    is: 'cr-buildbucket-client',

    /**
     * Compare build IDs by creation time.
     *
     * Build IDs are monotonically decreasing.
     *
     * A buildbucket build ID is a positive int64. This is too large for
     * JavaScript numbers; we cannot just parse them to integers, so we
     * keep them as strings.
     *
     * @param {string} a
     * @param {string} b
     * @return {number} Negative if `a` should go before `b`,
     *     0 if they're equal, and postive if `a` should go after `b`.
     */
    compareIds(a, b) {
      const d = b.length - a.length;
      if (d != 0) {
        return d;
      }
      if (a > b) {
        return -1;
      }
      if (a < b) {
        return 1;
      }
      return 0;
    },

    /**
     * Fired when the auth state changes.
     *
     * @event auth-change
     * @param {boolean} loggedIn Whether the OAuth flow successfully completed.
     */

    properties: {
      baseUrl: String,
      plugin: Object,

      // The auth state can be re-used for multiple instances of this
      // element on the same page, e.g. for the instances in both
      // cr-tryjob-picker and cr-buildbucket-view.
      _sharedAuthState: {
        type: Object,
        value: {
          oauth_client_id: null,
          oauth_configured: false,
          oauth_email: null,
          oauth_token: null,
        },
      },
    },

    /**
     * Fetch and store a new OAuth token if necessary.
     *
     * @return {Promise} Resolves when finished.
     */
    async getOAuthToken() {
      if (this._sharedAuthState.oauth_token) {
        return;
      }

      await this._configureOAuthLibrary();
      try {
        const token = await this._refreshToken();
        if (!this._oauthTokenIsValid(token)) {
          throw 'Received an invalid token';
        }
        this._sharedAuthState.oauth_token = token;
        this.fire('auth-change', {loggedIn: true});
      } catch (err) {
        console.warn('Failed to get refresh token; error:', err);
        this.fire('auth-change', {loggedIn: false});
      }
    },

    /**
     * Fetch the config object for this project.
     *
     * @param {string} project Gerrit project name.
     * @param {string} plugin Plugin name.
     * @return {Promise} Resolves to the fetched config object.
     */
    async getConfig(project, plugin) {
      return await this.plugin.restApi().get(
          `/projects/${encodeURIComponent(project)}/` +
          `${encodeURIComponent(plugin)}~config`);
    },

    /**
     * Search for Buildbucket builds given a criteria.
     *
     * @param {Object|Array} query Build search query.
     * See https://cr-buildbucket.appspot.com/_ah/api/explorer/#p/buildbucket/v1/buildbucket.search
     * for possible keys.
     *
     * If there are multiple values for the same parameter, pass an array
     * of arrays where each subarray is exactly two elements: param name and
     * value. Example: [["tag", "a:b"], ["tag", "c:d"]].
     * @return {Promise} Resolves to an Array of builds.
     */
    async searchBuilds(query) {
      const path = '_ah/api/buildbucket/v1/search';
      const q = new URLSearchParams(query);
      const res = await this._fetch('GET', path, q);
      return res.builds || [];
    },

    /**
     * Schedule builds.
     *
     * @param {Object[]} buildRequests An array of build requests.
     * @return {Promise} Resolves to an array of results, in the order of
     * buildRequests. Each result has either build or error property.
     */
    async scheduleBuilds(buildRequests) {
      if (buildRequests.length == 0) {
        return [];
      }
      const path = '_ah/api/buildbucket/v1/builds/batch';
      const req = {builds: buildRequests};
      const res = await this._fetch('PUT', path, null, req);
      return res.results || [];
    },

    /**
     * Make a Buildbucket request.
     *
     * @param {string} method HTTP method.
     * @param {Object} path URL path relative to this.baseURL.
     * @param {string|URLSearchParams} [query=null] URL query.
     * Either a falsy or a value with toString() method, e.g. a string or a
     * URLSearchParams.
     * @param {Object} [body=null] Request body for non-GET requests.
     * @return {Promise} Resolves to parsed JSON response body.
     */
    async _fetch(method, path, query = null, body = null) {
      if (path.startsWith('/')) {
        throw new Error('path parameter must be relative');
      }

      const baseUrl = this.baseUrl.replace(/\/^/, '');
      const qs = query ? query.toString() : '';
      const url = `${baseUrl}/${path}?${qs}`;

      const headers = new Headers({
        'Accept': 'application/json',

        // TODO(nodir): include version information crbug.com/gerrit/8791
        'User-Agent': 'Gerrit-Buildbucket plugin',
      });

      const accessToken = this._getSharedAccessToken();
      if (accessToken) {
        headers.set('Authorization', 'Bearer ' + accessToken);
      } else {
        console.log(`Making request with no bearer token to: ${url}`);
      }

      if (body) {
        headers.set('Content-Type', 'application/json');
      }

      const opts = {
        method,
        headers,
        body: body ? JSON.stringify(body) : null,
      };
      const response = await fetch(url, opts);
      if (!response.ok) {
        console.warn(
            `Buildbucket HTTP ${response.status}: ${method} ${path}`, query);
        const text = await response.text();
        let reason = null;
        try {
          // Try to parse the response as JSON.
          reason = JSON.parse(text);
        } catch (ex) {
          // Otherwise, reject with response text.
          reason = text;
        }
        throw reason;
      }

      const resBody = response.json();
      if (resBody.error) {
        throw resBody.error;
      }
      return resBody;
    },

    _getSharedAccessToken() {
      const token = this._sharedAuthState.oauth_token;
      if (!token) { return null; }
      return token.access_token;
    },

    /**
     * Use the gapi library to configure OAuth if necessary.
     *
     * This involves fetching the OAuth config from Gerrit, then loading the
     * gapi.auth library and initializing it. When completed, the state of this
     * element is updated.
     *
     * @return {Promise} Resolves upon completion.
     */
    async _configureOAuthLibrary() {
      if (this._sharedAuthState.oauth_configured) {
        return;
      }

      let failed = false;
      try {
        const loggedIn = await this.plugin.restApi().getLoggedIn();
        // No need to configure OAuth if no user is logged in, or if it's
        // already configured.
        if (!loggedIn) {
          return;
        }

        // The gapi library shares state between clients, so if this library
        // is used by another plugin, there may be unexpected results;
        // thus log a warning so that we can easily check if this happens.
        if (gapi.config && gapi.config.get()) {
          console.warn('gapi config loaded twice, gapi.config.get() =>',
                       gapi.config.get());
        }
        await new Promise((resolve) => {gapi.load('config_min', resolve);});
        const config = await this._getOAuthConfig();

        if (config.hasOwnProperty('auth_url') && config.auth_url) {
          gapi.config.update('oauth-flow/authUrl', config.auth_url);
        }
        if (config.hasOwnProperty('proxy_url') && config.proxy_url) {
          gapi.config.update('oauth-flow/proxyUrl', config.proxy_url);
        }
        this._sharedAuthState.oauth_client_id = config.client_id;
        this._sharedAuthState.oauth_email = config.email;

        // Loading auth has a side-effect. The URLs should be set before
        // loading it.
        await new Promise((resolve) => {
          gapi.load('auth', () => { gapi.auth.init(resolve); });
        });
      } catch (ex) {
        failed = true;
        console.warn('Failed to configure oauth:', ex)
      } finally {
        this._sharedAuthState.oauth_configured = !failed;
      }
    },

    /**
     * Request OAuth config info from the Gerrit REST API.
     *
     * @return {Promise} Resolves to a token object.
     */
    async _getOAuthConfig() {
      return await this.plugin.restApi().get('/accounts/self/oauthconfig');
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
    async _refreshToken(timeoutMs = 1000) {
      const opts = {
        client_id: this._sharedAuthState.oauth_client_id,
        immediate: true,
        scope: EMAIL_SCOPE,
        login_hint: this._sharedAuthState.oauth_email,
      };
      return await new Promise((resolve, reject) => {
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
    }
  });
})();
