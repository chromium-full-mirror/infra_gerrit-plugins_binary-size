/**
 * @license
 * Copyright 2021 The Chromium Authors. All rights reserved.
 * Use of this source code is governed by a BSD-style license that can be
 * found in the LICENSE file.
 */

import './test/test-setup';
import {BinarySizeTable} from './binary-size-table';
import {BinarySizeInfo} from './binary-size';

suite('binary-size-table basic tests', () => {
  const element = new BinarySizeTable({} as BinarySizeInfo);

  test('humanByteSize below first threshold', () => {
    assert.equal(element.humanByteSize(1024), '1024 B');
  });

  test('humanByteSize KiB', () => {
    assert.equal(element.humanByteSize(2048), '2.00 KiB');
  });

  test('humanByteSize MiB', () => {
    assert.equal(element.humanByteSize(12345678), '11.774 MiB');
  });

  test('humanByteSize above last threshold', () => {
    assert.equal(element.humanByteSize(111222333444555), '103583.8699 GiB');
  });

  test('humanByteSizeDelta zero', () => {
    assert.equal(element.humanByteSizeDelta(0, 0), '—');
  });

  test('humanByteSizeDelta positive', () => {
    assert.equal(element.humanByteSizeDelta(0, 1), '+1 B');
  });

  test('humanByteSizeDelta negative', () => {
    assert.equal(element.humanByteSizeDelta(123456, 0), '−120.56 KiB');
  });

  test('percentSizeDelta negative', () => {
    assert.equal(element.percentSizeDelta(10000000, 9686630), '−3.1337%');
  });
});
