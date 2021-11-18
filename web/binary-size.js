// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import {installChecksResult, DATA_SYMBOL} from './checks-result.js';
import './binary-size-table.js';

const DEFAULT_UPDATE_INTERVAL_MS = 1000 * 15;
const MAX_UPDATE_INTERVAL_MS = 1000 * 60 * 5;

const BUILDBUCKET_HOST = 'cr-buildbucket.appspot.com';

// This is used to prevent the plugin from registering on Checks multiple times.
let checksRegistered = false;

class BinarySize extends Polymer.Element {
  static get template() {
    return Polymer.html`
      <style>
        :host {
          border-top: 1px solid #ddd;
          display: block;
          margin: 1em 0;
        }
        .container {
          align-items: center;
          display: flex;
          flex-wrap: wrap;
        }
        .header {
          color: var(--primary-text-color);
          background-color: var(--table-header-background-color);
          justify-content: space-between;
          padding: var(--spacing-m) var(--spacing-l);
          border-bottom: 1px solid var(--border-color);
        }
        .header .label {
          font-family: var(--header-font-family);
          font-size: var(--font-size-h3);
          font-weight: var(--font-weight-h3);
          line-height: var(--line-height-h3);
          margin: 0 var(--spacing-l) 0 0;
        }
        .header .update {
          color: var(--secondary-text-color);
        }
      </style>
      <template is="dom-if" if="[[_binarySizeInfo.rows.length]]">
        <div class="header container">
          <div class="container">
            <h3 class="label">Binary size changes</h3>
            <div class="update">[[_statusString]]</div>
          </div>
        </div>
        <section class="builds">
          <binary-size-table
              binary-size-info="[[_binarySizeInfo]]"></binary-size-table>
        </section>
      </template>
    `;
  }

  static get is() {
    return 'binary-size';
  }

  static get properties() {
    return {
      plugin: Object,
      projectName: String,
      change: Object,
      revision: Object,

      _validPatchNums: {
        type: Array,
        computed: '_computeValidPatchNums(change, revision._number)',
        observer: '_refresh',
      },
      _pluginConfig: Object,
      _binarySizeInfo: Object,
      _cachedBuilds: {
        type: Array,
        value() { return [[], []]; },
      },
      _statusString: String,
      _needsUpdate: {
        type: Boolean,
        value: false,
      },
      _updateIntervalMs: {
        type: Number,
        value: DEFAULT_UPDATE_INTERVAL_MS,
      },
      _updateTimeoutID: Number,
    };
  }


  constructor() {
    super();
    this._boundListener = this._handleVisibilityChange.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener('visibilitychange', this._boundListener);
    if (!this.change) {
      console.warn('element attached without change property set.');
      return;
    }
    this.reload();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('visibilitychange', this._boundListener);
    this._clearUpdateTimeout();
  }

  _clearUpdateTimeout() {
    if (this._updateTimeoutID) {
      window.clearTimeout(this._updateTimeoutID);
      this._updateTimeoutID = null;
    }
  }

  /**
   * Reset the state of the element and fetch and display builds.
   */
  async reload() {
    const pluginName = this.plugin.getPluginName();
    const project = this.change.project;

    this._pluginConfig = await this.plugin.restApi().get(
        `/projects/${encodeURIComponent(project)}/${pluginName}~config`);
    if (!this._pluginConfig) {
      console.log('binary-size plugin not configured for this project.');
      return;
    }

    if (!window.buildbucket) {
      console.error('The "binary-size" plugin requires the "buildbucket"' +
                    ' plugin for searching builds. Please activate both.');
      return;
    }

    const {CacheObject, CHECKS_OPT_CACHE_KEY} = window.buildbucket;
    const optCache = new CacheObject(CHECKS_OPT_CACHE_KEY);
    if (optCache.read().optedIn && !checksRegistered) {
      checksRegistered = true;
      this.plugin.checks().register({
        fetch: (changeData) => this.fetchChecks(changeData),
      });
      this.plugin.hook('check-result-expanded').onAttached(installChecksResult);
    }

    await this._refresh();
  }

  _handleVisibilityChange(e) {
    if (!document.hidden && this._needsUpdate) {
      this._refresh();
      this._needsUpdate = false;
    }
  }

  _updateTimerFired() {
    if (document.hidden) {
      this._needsUpdate = true;
      return;
    }
    this._refresh();
  }

  /**
   * Fetch builds from Buildbucket, update the view with information about
   * binary size, and update the timeout depending on success/failure.
   */
  async _refresh() {
    if (!this._pluginConfig) {
      return;
    }

    const [tryBuilds, ciBuilds] = await this._tryGetNewBinarySizeBuilds(
        this.change, this._validPatchNums);
    const newBinarySizeInfo = this._processBinarySizeInfo(
        this._pluginConfig.builders, tryBuilds, ciBuilds);

    if (newBinarySizeInfo?.rows?.length) {
      this._binarySizeInfo = newBinarySizeInfo;
      this._statusString = this._getStatusString(this._validPatchNums);
      this._updateIntervalMs = DEFAULT_UPDATE_INTERVAL_MS;
      if (checksRegistered) {
        this.plugin.checks().announceUpdate();
      }
    } else {
      this._updateIntervalMs = Math.min(
          MAX_UPDATE_INTERVAL_MS,
          (1 + Math.random()) * this._updateIntervalMs * 2);
    }

    this._clearUpdateTimeout();
    this._updateTimeoutID = window.setTimeout(
        this._updateTimerFired.bind(this), this._updateIntervalMs);
  }

  /**
   * Returns a CheckRun and CheckResult which contain binary size information.
   *
   * For more information on the Checks API:
   *   https://gerrit.googlesource.com/gerrit/+/refs/heads/master/polygerrit-ui/app/api/checks.ts
   */
  async fetchChecks(changeData) {
    const {changeNumber, patchsetNumber, changeInfo} = changeData;

    // TODO(gavinmak): Clean up code and dedupe from _refresh().
    const patchsets = this._computeValidPatchNums(changeInfo, patchsetNumber);
    const [tryBuilds, ciBuilds] = await this._tryGetNewBinarySizeBuilds(
        changeInfo, patchsets);
    const binarySizeInfo = this._processBinarySizeInfo(
        this._pluginConfig.builders, tryBuilds, ciBuilds);

    // If there is no binary size info yet, return no runs or results.
    if (!binarySizeInfo?.rows?.length) {
      return {responseCode: 'OK'};
    }

    const runId = `//${BUILDBUCKET_HOST}/binary-size-plugin`;
    return {
      responseCode: 'OK',
      runs: [{
        change: changeNumber,
        patchset: patchsetNumber,
        attempt: binarySizeInfo.checkRunAttempt,
        externalId: runId,
        checkName: 'Binary Size',
        checkDescription:
            'This run shows how your change and patchset affect binary sizes',
        checkLink: 'https://chromium.googlesource.com/' +
            'infra/gerrit-plugins/binary-size/+/HEAD/README.md',
        status: 'COMPLETED',
        results: [{
          externalId: `${runId}/result`,
          category: binarySizeInfo.checkResultCategory,
          summary: 'Binary Size Changes',
          message: 'Expand to view the changes in binary sizes.',
        }],
        [DATA_SYMBOL]: {binarySizeInfo},
      }],
    };
  }

  /**
   * Returns the CheckResult category corresponding to builds.
   */
  getCheckResultCategory(builds, binarySizeRows) {
    const underBudget = !binarySizeRows.some(row => row.budgetExceeded);
    const underCreepBudget = !binarySizeRows.some(row => row.creepExceeded);
    if (underBudget && underCreepBudget) {
      return 'INFO';
    }
    if (builds.every(build => build.status === 'SUCCESS')) {
      return 'WARNING';
    }
    return 'ERROR';
  }

  /**
   * Returns the CheckRun attempt number corresponding to builds.
   */
  getCheckRunAttempt(builds) {
    const buildCount = {};
    builds.forEach(build => {
      const name = build.builder.builder;
      buildCount[name] = name in buildCount ? buildCount[name] + 1 : 1;
    });
    return Math.max(...Object.values(buildCount));
  }

  /**
   * Return builds from Buildbucket that contain information about binary size.
   */
  async _tryGetNewBinarySizeBuilds(change, patchsets) {
    // Get unique builders so we don't query for the same data more than once.
    const [tryBuilders, ciBuilders] = this._getUniqueTryAndCiBuilders();

    let tryBuilds = await this._getBuilds(
        tryBuilders, this._gerritChanges(change, patchsets), []);
    tryBuilds = this._selectRelevantBuilds(tryBuilds);
    let tryBuildToBuilderPair = new Map();
    tryBuilds.forEach((build) => {
      this._pluginConfig.builders.forEach((pair) => {
        if (build.builder.builder == pair.tryBuilder) {
          tryBuildToBuilderPair.set(build, pair);
        }
      });
    });
    let ciBuilds = await this._getBuilds(
      ciBuilders, [], this._revisionTags(tryBuildToBuilderPair));
    ciBuilds = this._selectRelevantBuilds(ciBuilds);

    return [tryBuilds, ciBuilds];
  }

  /**
   * Return unique try and ci builders from plugin configuration.
   */
  _getUniqueTryAndCiBuilders() {
    const tryBuilderMap = new Map();
    const ciBuilderMap = new Map();
    this._pluginConfig.builders.forEach((pair) => {
      // Use "bucket/builder" key to deduplicate.
      tryBuilderMap.set(
        `${pair.tryBucket}/${pair.tryBuilder}`,
        {bucket: pair.tryBucket, builder: pair.tryBuilder});
      ciBuilderMap.set(
        `${pair.ciBucket}/${pair.ciBuilder}`,
        {bucket: pair.ciBucket, builder: pair.ciBuilder});
    });
    return [
      Array.from(tryBuilderMap.values()), Array.from(ciBuilderMap.values())];
  }

  /**
   * Return the Buildbucket tags corresponding to the provided patchset numbers.
   */
  _gerritChanges(change, validPatchNums) {
    return validPatchNums.map((patchNum) => {
      return {
        host: this._pluginConfig.gerritHost,
        project: change.project,
        change: change._number,
        patchset: patchNum,
      }
    });
  }

  /**
   * Return the Buildbucket tags corresponding to the base revision of each
   * of the provided builds.
   */
  _revisionTags(tryBuildToBuilderPair) {
    const tags = new Map();
    tryBuildToBuilderPair.forEach((builderPair, build) => {
      const host = this._pluginConfig.gitHost;
      const project = builderPair.ciBuilderRepo || this.change.project;
      const revision = build.output.properties.got_revision;
      const value = `commit/gitiles/${host}/${project}/+/${revision}`;
      tags.set(value, {
        key: 'buildset',
        value: value,
      });
    });
    return Array.from(tags.values());
  }

  /**
   * Get builds that match any of the builders and any of the tags.
   */
  async _getBuilds(builders, gerritChanges, tags) {
    if (builders.length === 0 ||
        (tags.length === 0 && gerritChanges.length === 0)) {
      return [];
    }
    const bb = new window.buildbucket.BuildbucketV2Client(BUILDBUCKET_HOST);
    const fields = [
      'builder',
      'id',
      'status',
      'output.properties.fields.binarySizes',
      'output.properties.fields.gotRevision',
    ].map(f => `builds.*.${f}`).join(',');

    try {
      const requests = [];
      builders.forEach((builder) => {
        let builderID = window.buildbucket.convertLegacyBucket(builder.bucket);
        builderID.builder = builder.builder;
        tags.forEach((tag) => {
          requests.push({
            searchBuilds: {
              predicate: {
                builder: builderID,
                tags: [tag],
                includeExperimental: true,
              },
              fields,
              pageSize: 500,
            }
          });
        });
        gerritChanges.forEach((gerritChange) => {
          requests.push({
            searchBuilds: {
              predicate: {
                builder: builderID,
                gerritChanges: [gerritChange],
                includeExperimental: true,
              },
              fields,
              pageSize: 500,
            }
          });
        });
      });
      const res = await bb.batch({requests: requests});
      const builds = (res['responses'] || []).map((response) => {
        if ('error' in response) {
          console.error('Buildbucket response contains error',
                        response['error']);
          return [];
        }
        if (!('builds' in response['searchBuilds'])) {
          return [];
        }
        return response['searchBuilds']['builds'];
      });
      // Concatenate builds in all responses. Assume that the builds in the
      // response for each tag entry in tags are mutually exclusive, because
      // each tag represents one patchset of the CL.
      return Array.prototype.concat.apply([], builds);
    } catch (err) {
      console.error('Buildbucket search failed', err);
      return [];
    }
  }

  /**
   * Filter out builds that don't have properties needed to display binary size
   * information.
   */
  _selectRelevantBuilds(builds) {
    return builds.filter((build) => {
      if (!build.output || !build.output.properties) {
        return false;
      }
      const properties = build.output.properties

      return properties.got_revision && properties.binary_sizes;
    });
  }

  /**
   * Collate the information about builds into a list of info objects.
   * tryBuilds are tryjobs for the current CL. ciBuilds are builds that can be
   * used as a baseline for the calculation of binary size difference, typically
   * CI builds with base revisions that match tryBuilds.
   */
  _processBinarySizeInfo(builderPairs, tryBuilds, ciBuilds) {
    const results = [];
    let showBudgets = false;
    let showCreepBudgets = false;

    // For each definition of equivalent builder pairs, find builds that match
    // the bucket/builder names, and also have a mutually matching got_revision.
    builderPairs.forEach((pairDefinition) => {
      const selectedTryBuilds = tryBuilds.filter((tryBuild) => (
          window.buildbucket.identicalBucket(tryBuild.builder,
            window.buildbucket.convertLegacyBucket(pairDefinition.tryBucket)) &&
          tryBuild.builder.builder === pairDefinition.tryBuilder));

      const selectedCiBuilds = ciBuilds.filter((ciBuild) => (
          window.buildbucket.identicalBucket(ciBuild.builder,
            window.buildbucket.convertLegacyBucket(pairDefinition.ciBucket)) &&
          ciBuild.builder.builder === pairDefinition.ciBuilder));

      selectedTryBuilds.forEach((tryBuild) => {
        selectedCiBuilds.forEach((ciBuild) => {
          if (tryBuild.output.properties.got_revision !==
              ciBuild.output.properties.got_revision) {
            return;
          }
          const trySizeInfoDict = tryBuild.output.properties.binary_sizes;
          const ciSizeInfoDict = ciBuild.output.properties.binary_sizes;

          for (const item in trySizeInfoDict) {
            if (!ciSizeInfoDict.hasOwnProperty(item)) {
              continue;
            }
            if (!!trySizeInfoDict[item + '.budget']) {
              showBudgets = true
            }
            if (!!trySizeInfoDict[item + '.creepBudget']) {
              showCreepBudgets = true
            }
            // Ensure that it's only the items representing the actual
            // 'binary' that get returned in the result set - marker entries
            // such as budget & owner are included in the record as associated
            // properties and should not create distinct records themselves.
            if (!item.endsWith('.budget') &&
                !item.endsWith('.creepBudget') &&
                !item.endsWith('.owner')) {
              results.push({
                id: tryBuild.id,
                builder: pairDefinition.tryBuilder,
                binary: item,
                trySize: trySizeInfoDict[item],
                tryUrl: tryBuild.url,
                ciSize: ciSizeInfoDict[item],
                ciUrl: ciBuild.url,
                tryBudget: trySizeInfoDict[item + '.budget'],
                budgetExceeded: trySizeInfoDict[item] > trySizeInfoDict[item + '.budget'],
                tryCreepBudget: trySizeInfoDict[item + '.creepBudget'],
                creepExceeded: (trySizeInfoDict[item] - ciSizeInfoDict[item] >
                                trySizeInfoDict[item + '.creepBudget']),
                ownerUrl: trySizeInfoDict[item + '.owner'],
              });
            }
          }
        });
      });
    });

    const rows = this._sortUniqueInfoRows(results);
    const allBuilds = [...tryBuilds, ...ciBuilds];
    return {
      rows,
      showBudgets,
      showCreepBudgets,
      checkRunAttempt: this.getCheckRunAttempt(allBuilds),
      checkResultCategory: this.getCheckResultCategory(allBuilds, rows),
    };
  }

  /**
   * Sort rows of binary size information by builder, and keep only the latest
   * build for each.
   */
  _sortUniqueInfoRows(rows) {
    const compareBuilderName = (a, b) => {
      return (a.builder.localeCompare(b.builder) ||
              a.binary.localeCompare(b.binary));
    };
    const compareId = (a, b) => {
      return -window.buildbucket.compareBuildIds(a.id, b.id);
    };
    return this._sortUniqueItems(rows, compareBuilderName, compareId);
  }

  /**
   * Sort items by primaryCmp then by secondaryCmp. Remove consecutive items
   * which are equal by primaryCmp.
   */
  _sortUniqueItems(items, primaryCmp, secondaryCmp) {
    const sorted = items.slice().sort((a, b) => {
      return primaryCmp(a, b) || secondaryCmp(a, b);
    });
    return sorted.filter((item, i) => {
      return i == 0 || primaryCmp(sorted[i-1], item) != 0;
    });
  }

  /**
   * Construct a description string for the given patchset numbers.
   */
  _getStatusString(validPatchNums) {
    let patchStatus = '';
    if (validPatchNums) {
      if (validPatchNums.length === 1) {
        patchStatus = `Showing results from patch set ${validPatchNums[0]}. `;
      } else {
        const begin = Math.min(...validPatchNums);
        const end = Math.max(...validPatchNums);
        patchStatus = `Showing results from patch sets ${begin}-${end}. `;
      }
    }
    return patchStatus + 'Last updated at ' + new Date().toLocaleTimeString();
  }

  /**
   * List numbers of patchsets (revisions) that are applicable.
   *
   * The reason why this is not just the current patchset number is because
   * there may have been a succession of "trivial" changes before the current
   * patchset.
   *
   * @param {Object} change A Gerrit ChangeInfo object.
   * @param {number} patchNum Revision number of currently displayed patch.
   * @return {Array<number>} Revision numbers for the displayed builds.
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
  }
}

customElements.define(BinarySize.is, BinarySize);
