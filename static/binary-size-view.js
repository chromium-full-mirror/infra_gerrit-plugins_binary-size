// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
import {binarySizeViewTemplate} from './binary-size-view_html.js';

const DEFAULT_UPDATE_INTERVAL_MS = 1000 * 15;
const MAX_UPDATE_INTERVAL_MS = 1000 * 60 * 5;

const BUILDBUCKET_HOST = 'cr-buildbucket.appspot.com';

class BinarySizeView extends Polymer.Element {
  static get template() {
    return binarySizeViewTemplate;
  }

  static get is() {
    return 'binary-size-view';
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
      _binarySizeInfo: {
        type: Array,
        value() { return []; },
      },
      _statusString: String,
      _needsUpdate: {
        type: Boolean,
        value: false,
      },
      _showBudgets: {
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
    if (!window.buildbucket) {
      console.error('The "binary-size" plugin requires the "buildbucket"' +
                    ' plugin for searching builds. Please activate both.');
    }

    const newBinarySizeInfo = await this._tryGetNewBinarySizeInfo();
    if (newBinarySizeInfo != null) {
      this._binarySizeInfo = this._sortUniqueInfoRows(newBinarySizeInfo);
      this._statusString = this._getStatusString(this._validPatchNums);
      this._updateIntervalMs = DEFAULT_UPDATE_INTERVAL_MS;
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
   * Fetch builds from Buildbucket and return information about binary size, or
   * null in case of failure.
   */
  async _tryGetNewBinarySizeInfo() {
    const tryBuckets = new Set();
    const ciBuckets = new Set();
    this._pluginConfig.builders.forEach((pair) => {
      tryBuckets.add(pair.tryBucket);
      ciBuckets.add(pair.ciBucket);
    });

    let tryBuilds = await this._getBuilds(
        tryBuckets, this._gerritChanges(this._validPatchNums), []);
    if (tryBuilds == null) {
      return null;
    }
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
      ciBuckets, [], this._revisionTags(tryBuildToBuilderPair));
    if (ciBuilds == null) {
      return null;
    }
    ciBuilds = this._selectRelevantBuilds(ciBuilds);

    return this._collateBinarySizeInfoFromBuildPairs(
        this._pluginConfig.builders, tryBuilds, ciBuilds);
  }

  /**
   * Return the Buildbucket tags corresponding to the provided patchset numbers.
   */
  _gerritChanges(validPatchNums) {
    return validPatchNums.map((patchNum) => {
      const host = this._pluginConfig.gerritHost;
      const changeNum = this.change._number;
      return {
        host: host,
        project: this.change.project,
        change: changeNum,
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
   * Get builds that match any of the buckets and any of the tags.
   */
  async _getBuilds(buckets, gerritChanges, tags) {
    if (buckets.length === 0 ||
        (tags.length === 0 && gerritChanges.length === 0)) {
      return [];
    }
    const bb = new window.buildbucket.BuildbucketV2Client(BUILDBUCKET_HOST);
    const buildFields = 'builds.*.builder,builds.*.id,builds.*.output.properties.fields.binarySizes,builds.*.output.properties.fields.gotRevision';

    try {
      const requests = [];
      buckets.forEach((bucket) => {
        tags.forEach((tag) => {
          requests.push({
            searchBuilds: {
              predicate: {
                builder: window.buildbucket.convertLegacyBucket(bucket),
                tags: [tag],
                includeExperimental: true,
              },
              fields: buildFields,
              pageSize: 500,
            }
          });
        });
        gerritChanges.forEach((gerritChange) => {
          requests.push({
            searchBuilds: {
              predicate: {
                builder: window.buildbucket.convertLegacyBucket(bucket),
                gerritChanges: [gerritChange],
                includeExperimental: true,
              },
              fields: buildFields,
              pageSize: 500,
            }
          });
        });
      });
      const res = await bb.batch({requests: requests});
      const builds = res['responses'].map((response) => {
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
      return null;
    }
  }

  /**
   * Filter out builds that don't have properties needed to display binary size
   * information. This also mutates the builds to populate properties based on
   * result_details_json.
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
  _collateBinarySizeInfoFromBuildPairs(builderPairs, tryBuilds, ciBuilds) {
    const results = [];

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
              this._showBudgets = true
            }
            // Ensure that it's only the items representing the actual
            // 'binary' that get returned in the result set - marker entries
            // such as budget & owner are included in the record as associated
            // properties and should not create distinct records themselves.
            if (!item.endsWith(".budget") && !item.endsWith(".owner")) {
              results.push({
                id: tryBuild.id,
                builder: pairDefinition.tryBuilder,
                binary: item,
                trySize: trySizeInfoDict[item],
                tryUrl: tryBuild.url,
                ciSize: ciSizeInfoDict[item],
                ciUrl: ciBuild.url,
                tryBudget: trySizeInfoDict[item + '.budget'],
                ownerUrl: trySizeInfoDict[item + '.owner'],
              });
            }
          }
        });
      });
    });
    return results;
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

  /**
   * Convert a positive number of bytes to a human-readable string.
   */
  _humanByteSize(bytes) {
    const units = ['B', 'KiB', 'MiB', 'GiB'];
    const decPoints = [0, 2, 3, 4];
    let unitIndex = 0;
    while (Math.abs(bytes) >= 2048 && unitIndex < units.length - 1) {
      bytes /= 1024;
      unitIndex += 1;
    }
    return `${bytes.toFixed(decPoints[unitIndex])} ${units[unitIndex]}`;
  }

  /**
   * Return a plus for positive numbers, a minus for negative numbers.
   */
  _signFor(number) {
    if (number > 0) {
      return '+';
    } else if (number < 0) {
      return '\u2212'; // MINUS SIGN
    } else {
      return '';
    }
  }

  /**
   * Convert a difference between two numbers of bytes to a human-readable
   * string, with plus or minus in front.
   */
  _humanByteSizeDelta(before, after) {
    const delta = after - before;
    if (delta == 0) {
      return '\u2014'; // EM DASH
    }
    return this._signFor(delta) + this._humanByteSize(Math.abs(delta));
  }

  /**
   * Convert a difference between two numbers to a percentage with 4 decimal
   * places, with plus or minus in front.
   */
  _percentSizeDelta(before, after) {
    const delta = ((after - before) / before) * 100;
    if (delta == 0) {
      return '\u2014'; // EM DASH
    }
    return this._signFor(delta) + Math.abs(delta).toFixed(4) + '%';
  }

  /**
   * Convert a difference between a size and it's corresponding budget (in
   * bytes) to a human readable string showing the space remaining or the
   * deficit (in parenthesis).
   */
  _humanByteSizeRemainingBudget(budget, size) {
    const delta = budget - size;
    if (delta == 0) {
      return '\u2014'; // EM DASH
    }
    if (delta > 0) {
      return this._humanByteSize(Math.abs(delta));
    } else {
      // deficit denoted by parenthesis - e.g.: (VALUE)
      return '\u0028' + this._humanByteSize(Math.abs(delta)) + '\u0029';
    }
  }

  _subtract(a, b) {
    return a - b;
  }

  _checkGreaterThan(a, b) {
    return a > b;
  }

  _checkLessThanEqualTo(a, b) {
    return a <= b;
  }
}

customElements.define(BinarySizeView.is, BinarySizeView);
