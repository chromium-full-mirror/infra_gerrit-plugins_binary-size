<!DOCTYPE html>
<!--
Copyright 2021 The Chromium Authors. All rights reserved.
Use of this source code is governed by a BSD-style license that can be
found in the LICENSE file.
-->
<meta name="viewport" content="width=device-width, minimum-scale=1.0, initial-scale=1.0, user-scalable=yes">
<title>binary-size-table</title>

<script src="../node_modules/@webcomponents/webcomponentsjs/webcomponents-loader.js"></script>
<script src="../node_modules/web-component-tester/browser.js"></script>

<test-fixture id="basic">
  <template>
    <binary-size-table></binary-size-table>
  </template>
</test-fixture>

<script type="module">
  import './common-test-setup.js';
  import '../static/binary-size-table.js';

  suite('binary-size-table basic tests', () => {
    let element;

    setup(() => {
      element = fixture('basic');
    });

    test('_humanByteSize below first threshold', () => {
      assert.equal(element._humanByteSize(1024), '1024 B');
    });

    test('_humanByteSize KiB', () => {
      assert.equal(element._humanByteSize(2048), '2.00 KiB');
    });

    test('_humanByteSize MiB', () => {
      assert.equal(element._humanByteSize(12345678), '11.774 MiB');
    });

    test('_humanByteSize above last threshold', () => {
      assert.equal(element._humanByteSize(111222333444555), '103583.8699 GiB');
    });

    test('_humanByteSizeDelta zero', () => {
      assert.equal(element._humanByteSizeDelta(0, 0), '—');
    });

    test('_humanByteSizeDelta positive', () => {
      assert.equal(element._humanByteSizeDelta(0, 1), '+1 B');
    });

    test('_humanByteSizeDelta negative', () => {
      assert.equal(element._humanByteSizeDelta(123456, 0), '−120.56 KiB');
    });

    test('_percentSizeDelta negative', () => {
      assert.equal(element._percentSizeDelta(10000000, 9686630), '−3.1337%');
    });
  });
</script>
