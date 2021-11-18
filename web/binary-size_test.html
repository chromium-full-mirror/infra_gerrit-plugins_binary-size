<!DOCTYPE html>
<!--
Copyright 2017 The Chromium Authors. All rights reserved.
Use of this source code is governed by a BSD-style license that can be
found in the LICENSE file.
-->
<meta name="viewport" content="width=device-width, minimum-scale=1.0, initial-scale=1.0, user-scalable=yes">
<title>binary-size</title>

<script src="../node_modules/@webcomponents/webcomponentsjs/webcomponents-loader.js"></script>
<script src="../node_modules/web-component-tester/browser.js"></script>

<test-fixture id="basic">
  <template>
    <binary-size></binary-size>
  </template>
</test-fixture>

<script type="module">
  import './common-test-setup.js';
  import {
    BuildbucketV1Client,
    BuildbucketV2Client,
    convertLegacyBucket,
    identicalBucket,
  } from './common-test-setup.js';
  import '../static/binary-size.js';

  suite('binary-size basic tests', () => {
    let element;
    let sandbox;

    setup(() => {
      element = fixture('basic');
      Object.assign(element, {
        plugin: {
          getPluginName() { return 'binary-size'; },
          restApi() {
            return {
              getLoggedIn: async () => true,
            };
          },
        },
        change: {
          project: 'project-foo',
          _number: 1,
          revisions: {
            'deadbeef': {
              _number: 1,
            },
          },
        },
        _pluginConfig: {
          gerritHost: 'gerrit.example.com',
          buckets: [],
          builders: [],
        },
        revision: {
          _number: 1,
        },
      });

      window.buildbucket = {
        getAccessToken: async () => null,
        compareBuildIds: (a, b) => b - a,
        convertLegacyBucket,
        identicalBucket,
        BuildbucketV1Client,
        BuildbucketV2Client,
      };

      sandbox = sinon.sandbox.create();
    });

    teardown(() => {
      sandbox.restore();
    });

    test('_getBuilds empty batch response', async () => {
      sandbox.stub(window.buildbucket.BuildbucketV2Client.prototype, 'batch')
          .returns(Promise.resolve({}));

      const builders = [
          {bucket: 'some.bucket', builder: 'builder1'},
          {bucket: 'a.b.c', builder: 'builder2'},
      ];
      assert.deepEqual(
          await element._getBuilds(builders, ['buildset:foo/bar', 'baz'], []),
          []);
    });

    test.skip('_getBuilds', async () => {
      const searchBuilds = sandbox.stub(
          window.buildbucket.BuildbucketV1Client.prototype, 'searchBuilds');
      searchBuilds.onCall(0).returns(Promise.resolve(['build1', 'build2']));
      searchBuilds.onCall(1).returns(Promise.resolve(['build3']));

      const builders = [
          {bucket: 'some.bucket', builder: 'builder1'},
          {bucket: 'a.b.c', builder: 'builder2'},
      ];
      assert.deepEqual(
          await element._getBuilds(builders, ['buildset:foo/bar', 'baz']),
          ['build1', 'build2', 'build3']);
      const params = searchBuilds.getCall(0).args[0];
      assert.deepEqual(params.getAll('tag'), ['buildset:foo/bar']);
      assert.deepEqual(params.getAll('bucket'), ['some.bucket', 'a.b.c']);
    });

    test('_selectRelevantBuilds', () => {
      const builds = [
          {output: {properties: {got_revision: 'abc', binary_sizes: {}}}},
          {output: {properties: {got_revision: 'abc'}}},
          {output: {}},
          {}];
      assert.deepEqual(element._selectRelevantBuilds(builds), [builds[0]]);
    });

    test('_sortUniqueInfoRows sorts', () => {
      const rows = [
          {builder: 'abc', binary: 'b.so', id: '2'},
          {builder: 'abc', binary: 'a.so', id: '1'},
      ];
      assert.deepEqual(element._sortUniqueInfoRows(rows), [rows[1], rows[0]]);
    });

    test('_sortUniqueInfoRows keeps only latest', () => {
      const rows = [
          {builder: 'abc', binary: 'a.so', id: '3'},
          {builder: 'abc', binary: 'b.so', id: '2'},
          {builder: 'abc', binary: 'a.so', id: '1'},
      ];
      // Remember: build IDs are monotonically decreasing.
      assert.deepEqual(element._sortUniqueInfoRows(rows), [rows[2], rows[1]]);
    });

    test('_getUniqueTryAndCiBuilders', () => {
      element._pluginConfig = {builders: [{
          'tryBucket': 'luci.project.try', 'tryBuilder': 'builder1',
          'ciBucket': 'luci.project.ci', 'ciBuilder': 'Builder 1',
      }, {
          'tryBucket': 'luci.project.try', 'tryBuilder': 'builder2',
          // This should be deduplicated.
          'ciBucket': 'luci.project.ci', 'ciBuilder': 'Builder 1',
      }]};
      assert.deepEqual(element._getUniqueTryAndCiBuilders(), [[
          {bucket: 'luci.project.try', builder: 'builder1'},
          {bucket: 'luci.project.try', builder: 'builder2'},
      ],
      [
          {bucket: 'luci.project.ci', builder: 'Builder 1'},
      ]]);
    });

    test('_revisionTags', () => {
      element.change = {project: 'src'};
      element._pluginConfig = {gitHost: 'host'};
      const tryBuildToBuilderPair = new Map([
          [{output: {properties: {got_revision: 'beef'}}}, {ciBuilderRepo: ''}],
          [{output: {properties: {got_revision: 'a3ee'}}}, {ciBuilderRepo: ''}],
          [{output: {properties: {got_revision: 'beef'}}}, {ciBuilderRepo: ''}],
      ]);
      assert.deepEqual(element._revisionTags(tryBuildToBuilderPair), [
        {key: 'buildset', value: 'commit/gitiles/host/src/+/beef'},
        {key: 'buildset', value: 'commit/gitiles/host/src/+/a3ee'},
      ]);
    });

    const BUILDERS = [{
        'tryBucket': 'luci.project.try', 'tryBuilder': 'builder1',
        'ciBucket': 'luci.project.ci', 'ciBuilder': 'Builder 1',
    }, {
        'tryBucket': 'luci.project.try', 'tryBuilder': 'builder2',
        'ciBucket': 'luci.project.ci', 'ciBuilder': 'Builder 2',
    }, {
        'tryBucket': 'luci.other.try', 'tryBuilder': 'builder1',
        'ciBucket': 'luci.other.ci', 'ciBuilder': 'Builder 1',
    }];
    Object.freeze(BUILDERS);

    test('_binarySizeInfo basic', () => {
      assert.deepEqual(element._processBinarySizeInfo(BUILDERS, [
          {builder: {builder: "builder1", project: 'project', bucket: 'try'},
           tags: ['builder:builder1'],
           id: '7', url: 'http://example.org/builder1/7',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1337, 'a.owner': 'owner', 'a.budget': 1339}}}},
      ], [
          {builder: {builder: "Builder 1", project: 'project', bucket: 'ci'},
           tags: ['builder:Builder 1'],
           id: '8', url: 'http://example.org/Builder%201/8',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1338, 'a.owner': 'owner', 'a.budget': 1339}}}},
      ]).rows, [{
          id: '7',
          builder: 'builder1',
          binary: 'a',
          trySize: 1337,
          tryUrl: 'http://example.org/builder1/7',
          ciSize: 1338,
          ciUrl: 'http://example.org/Builder%201/8',
          tryBudget: 1339,
          budgetExceeded: false,
          tryCreepBudget: undefined,
          creepExceeded: false,
          ownerUrl: 'owner',
      }]);
    });

    test('_binarySizeInfo with no budgets', () => {
      assert.deepEqual(element._processBinarySizeInfo(BUILDERS, [
          {builder: {builder: "builder1", project: 'project', bucket: 'try'},
           tags: ['builder:builder1'],
           id: '7', url: 'http://example.org/builder1/7',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1337, 'a.owner': 'owner'}}}},
      ], [
          {builder: {builder: "Builder 1", project: 'project', bucket: 'ci'},
           tags: ['builder:Builder 1'],
           id: '8', url: 'http://example.org/Builder%201/8',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1338, 'a.owner': 'owner'}}}},
      ]).rows, [{
          id: '7',
          builder: 'builder1',
          binary: 'a',
          trySize: 1337,
          tryUrl: 'http://example.org/builder1/7',
          ciSize: 1338,
          ciUrl: 'http://example.org/Builder%201/8',
          tryBudget: undefined,
          budgetExceeded: false,
          tryCreepBudget: undefined,
          creepExceeded: false,
          ownerUrl: 'owner',
      }]);
    });

    test('_binarySizeInfo with exceeded budget', () => {
      assert.deepEqual(element._processBinarySizeInfo(BUILDERS, [
          {builder: {builder: "builder1", project: 'project', bucket: 'try'},
           tags: ['builder:builder1'],
           id: '7', url: 'http://example.org/builder1/7',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1337, 'a.owner': 'owner', 'a.budget': 1}}}},
      ], [
          {builder: {builder: "Builder 1", project: 'project', bucket: 'ci'},
           tags: ['builder:Builder 1'],
           id: '8', url: 'http://example.org/Builder%201/8',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1338, 'a.owner': 'owner', 'a.budget': 1}}}},
      ]).rows, [{
          id: '7',
          builder: 'builder1',
          binary: 'a',
          trySize: 1337,
          tryUrl: 'http://example.org/builder1/7',
          ciSize: 1338,
          ciUrl: 'http://example.org/Builder%201/8',
          tryBudget: 1,
          budgetExceeded: true,
          tryCreepBudget: undefined,
          creepExceeded: false,
          ownerUrl: 'owner',
      }]);
    });

    test('_binarySizeInfo with creep budget', () => {
      assert.deepEqual(element._processBinarySizeInfo(BUILDERS, [
          {builder: {builder: "builder1", project: 'project', bucket: 'try'},
           tags: ['builder:builder1'],
           id: '7', url: 'http://example.org/builder1/7',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1337, 'a.owner': 'owner', 'a.budget': 2, 'a.creepBudget': 1}}}},
      ], [
          {builder: {builder: "Builder 1", project: 'project', bucket: 'ci'},
           tags: ['builder:Builder 1'],
           id: '8', url: 'http://example.org/Builder%201/8',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1338, 'a.owner': 'owner', 'a.budget': 2, 'a.creepBudget': 1}}}},
      ]).rows, [{
          id: '7',
          builder: 'builder1',
          binary: 'a',
          trySize: 1337,
          tryUrl: 'http://example.org/builder1/7',
          ciSize: 1338,
          ciUrl: 'http://example.org/Builder%201/8',
          tryBudget: 2,
          budgetExceeded: true,
          tryCreepBudget: 1,
          creepExceeded: false,
          ownerUrl: 'owner',
      }]);
    });

    test('_binarySizeInfo with exceeded creep budget', () => {
      assert.deepEqual(element._processBinarySizeInfo(BUILDERS, [
          {builder: {builder: "builder1", project: 'project', bucket: 'try'},
           tags: ['builder:builder1'],
           id: '7', url: 'http://example.org/builder1/7',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1340, 'a.owner': 'owner', 'a.budget': 2, 'a.creepBudget': 1}}}},
      ], [
          {builder: {builder: "Builder 1", project: 'project', bucket: 'ci'},
           tags: ['builder:Builder 1'],
           id: '8', url: 'http://example.org/Builder%201/8',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1337, 'a.owner': 'owner', 'a.budget': 2, 'a.creepBudget': 1}}}},
      ]).rows, [{
          id: '7',
          builder: 'builder1',
          binary: 'a',
          trySize: 1340,
          tryUrl: 'http://example.org/builder1/7',
          ciSize: 1337,
          ciUrl: 'http://example.org/Builder%201/8',
          tryBudget: 2,
          budgetExceeded: true,
          tryCreepBudget: 1,
          creepExceeded: true,
          ownerUrl: 'owner',
      }]);
    });

    test('_binarySizeInfo no match on bucket', () => {
      assert.deepEqual(element._processBinarySizeInfo(BUILDERS, [
          {builder: {builder: "builder1", project: 'project', bucket: 'try'},
           tags: ['builder:builder1'],
           id: '7', url: 'http://example.org/builder1/7',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1337, 'a.owner': 'owner', 'a.budget': 1}}}},
      ], [
          {builder: {builder: "Builder 1", project: 'project', bucket: 'other'},
           tags: ['builder:Builder 1'],
           id: '8', url: 'http://example.org/Builder%201/8',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1338, 'a.owner': 'owner', 'a.budget': 1}}}},
      ]).rows, []);
    });

    test('_binarySizeInfo no match on binary', () => {
      assert.deepEqual(element._processBinarySizeInfo(BUILDERS, [
          {builder: {builder: "builder1", project: 'project', bucket: 'try'},
           tags: ['builder:builder1'],
           id: '7', url: 'http://example.org/builder1/7',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1337, 'a.owner': 'owner', 'a.budget': 1}}}},
      ], [
          {builder: {builder: "Builder 1", project: 'project', bucket: 'ci'},
           tags: ['builder:Builder 1'],
           id: '8', url: 'http://example.org/Builder%201/8',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'b': 1338, 'b.owner': 'owner', 'b.budget': 1}}}},
      ]).rows, []);
    });

      test('_binarySizeInfo multiple try builds', () => {
      const result = element._processBinarySizeInfo(BUILDERS, [
          {builder: {builder: "builder1", project: 'project', bucket: 'try'},
           tags: ['builder:builder1'],
           id: '7', url: 'http://example.org/builder1/7',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1337, 'b': 2222}}}},
          {builder: {builder: "builder1", project: 'project', bucket: 'try'},
           tags: ['builder:builder1'],
           id: '7', url: 'http://example.org/builder1/7',
           output: {
               properties: {
                   got_revision: 'da39a3ee', binary_sizes: {
                       'a': 1111}}}},
          {builder: {builder: "builder1", project: 'project', bucket: 'try'},
           tags: ['builder:builder1'],
           id: '7', url: 'http://example.org/builder1/7',
           output: {
               properties: {
                   got_revision: 'da39a3ee', binary_sizes: {
                       'a': 1110}}}},
      ], [
          {builder: {builder: "Builder 1", project: 'project', bucket: 'ci'},
           tags: ['builder:Builder 1'],
           id: '8', url: 'http://example.org/Builder%201/8',
           output: {
               properties: {
                   got_revision: 'deadbeef', binary_sizes: {
                       'a': 1338, 'b': 2223}}}},
          {builder: {builder: "Builder 1", project: 'project', bucket: 'ci'},
           tags: ['builder:Builder 1'],
           id: '8', url: 'http://example.org/Builder%201/8',
           output: {
               properties: {
                   got_revision: 'da39a3ee', binary_sizes: {
                       'a': 1112}}}},
      ]).rows;
      assert.equal(result.length, 2);
      assert.equal(result[0].builder, 'builder1');
      assert.equal(result[0].binary, 'a');
      assert.equal(result[0].ciSize, 1338);
      assert.equal(result[1].builder, 'builder1');
      assert.equal(result[1].binary, 'b');
      assert.equal(result[1].ciSize, 2223);
    });

    test.skip('exponential backoff', async () => {
      assert.isNotOk(element._updateTimeoutID);
      sandbox.stub(
          window.buildbucket.BuildbucketV1Client.prototype, 'searchBuilds',
          () => Promise.reject('nope'));
      const timeoutMs = element._updateIntervalMs;
      await element._refresh();
      assert.isAbove(element._updateIntervalMs, 2 * timeoutMs);
      assert.isOk(element._updateTimeoutID);
    });

    test('valid patch numbers', () => {
      let change = {
        revisions: {
          rev1: {_number: 1, kind: 'TRIVIAL_REBASE'},
          rev2: {_number: 2, kind: 'TRIVIAL_REBASE'},
          rev3: {_number: 3, kind: 'TRIVIAL_REBASE'},
        },
      };
      assert.deepEqual(element._computeValidPatchNums(change, 3), [3, 2, 1]);
      assert.deepEqual(element._computeValidPatchNums(change, 2), [2, 1]);

      change.status = 'MERGED';
      assert.deepEqual(element._computeValidPatchNums(change, 3), [2, 1]);

      change = {
        revisions: {
          rev1: {_number: 1, kind: 'TRIVIAL_REBASE'},
          rev2: {_number: 2, kind: 'REBASE'},
          rev3: {_number: 3, kind: 'TRIVIAL_REBASE'},
        },
      };

      assert.deepEqual(element._computeValidPatchNums(change, 3), [3, 2]);
    });

    test('reload registers checks only once', async () => {
      class fakeCache {
        constructor() {
          return 'asdf';
        }
        read() {
          return {optedIn: true};
        }
      };
      Object.assign(window.buildbucket, {
        CacheObject: fakeCache,
        CHECKS_OPT_CACHE_KEY: 'foo',
      });

      const stub = sandbox.stub();
      Object.assign(element, {
        plugin: {
          getPluginName: () => 'binary-size',
          restApi: () => ({
            get: () => Promise.resolve({_account_id: 123}),
          }),
          checks: () => ({register: stub}),
          hook: () => ({onAttached: () => {}}),
        },
      });

      // Wrap in try/catch since we're only testing checks registration.
      try {
        await element.reload();
      } catch (e) {}
      sinon.assert.calledOnce(stub);

      try {
        await element.reload();
      } catch (e) {}
      sinon.assert.calledOnce(stub);
    });

    test('getCheckRunAttempt', () => {
      assert.deepEqual(element.getCheckRunAttempt([
        {builder: {builder: 'a'}},
      ]), 1);
      assert.deepEqual(element.getCheckRunAttempt([
        {builder: {builder: 'a'}},
        {builder: {builder: 'b'}},
      ]), 1);
      assert.deepEqual(element.getCheckRunAttempt([
        {builder: {builder: 'a'}},
        {builder: {builder: 'a'}},
        {builder: {builder: 'b'}},
      ]), 2);
      assert.deepEqual(element.getCheckRunAttempt([
        {builder: {builder: 'a'}},
        {builder: {builder: 'a'}},
        {builder: {builder: 'b'}},
        {builder: {builder: 'b'}},
        {builder: {builder: 'b'}},
      ]), 3);
    });

    test('getCheckResultCategory', () => {
      // If all no budgets were exceeded, category should be INFO.
      let binarySizeRows = [
        {budgetExceeded: false},
        {budgetExceeded: false},
      ];
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
      ], binarySizeRows), 'INFO');
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'FAILURE'},
      ], binarySizeRows), 'INFO');

      // If at least one budget was exceeded, category should be based on
      // builds.
      binarySizeRows = [
        {budgetExceeded: true},
        {budgetExceeded: false},
      ];
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
      ], binarySizeRows), 'WARNING');
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
        {status: 'FAILURE'},
      ], binarySizeRows), 'ERROR');

      // If no creep budgets were exceeded, category should be INFO.
      binarySizeRows = [
        {creepExceeded: false},
        {creepExceeded: false},
      ];
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
      ], binarySizeRows), 'INFO');
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'FAILURE'},
      ], binarySizeRows), 'INFO');

      // If at least one creep budget was exceeded, category should be based on
      // builds.
      binarySizeRows = [
        {creepExceeded: false},
        {creepExceeded: true},
      ];
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
      ], binarySizeRows), 'WARNING');
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
        {status: 'FAILURE'},
      ], binarySizeRows), 'ERROR');

      // If no budgets were exceeded and no creep budgets were exceeded,
      // category should be INFO.
      binarySizeRows = [
        {creepExceeded: false, budgetExceeded: false},
        {creepExceeded: false, budgetExceeded: false},
      ];
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
      ], binarySizeRows), 'INFO');
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'FAILURE'},
      ], binarySizeRows), 'INFO');

      // If no budgets were exceeded but at least one creep budget was exceeded,
      // category should be based on builds.
      binarySizeRows = [
        {creepExceeded: false, budgetExceeded: false},
        {creepExceeded: true, budgetExceeded: false},
      ];
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
      ], binarySizeRows), 'WARNING');
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
        {status: 'FAILURE'},
      ], binarySizeRows), 'ERROR');

      // If no creep budgets were exceeded but at least budget was exceeded,
      // category should be based on builds.
      binarySizeRows = [
        {creepExceeded: false, budgetExceeded: false},
        {creepExceeded: false, budgetExceeded: true},
      ];
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
      ], binarySizeRows), 'WARNING');
      assert.deepEqual(element.getCheckResultCategory([
        {status: 'SUCCESS'},
        {status: 'FAILURE'},
      ], binarySizeRows), 'ERROR');
    });
  });
</script>
