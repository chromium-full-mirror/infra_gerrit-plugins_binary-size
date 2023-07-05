/**
 * @license
 * Copyright 2021 The Chromium Authors. All rights reserved.
 * Use of this source code is governed by a BSD-style license that can be
 * found in the LICENSE file.
 */

import {BinarySizeTable} from './binary-size-table';

export const DATA_SYMBOL = Symbol('chromeBinarySizeData');

// eslint-disable-next-line  @typescript-eslint/no-explicit-any
export async function installChecksResult(element: any) {
  if (!element?.result) return;

  // Remove message div with raw message string.
  const {host} = element.getRootNode();
  const messageElement = host.querySelector('.message');
  if (messageElement) {
    host.removeChild(messageElement);
  }

  element.appendChild(
    new BinarySizeTable(element.result[DATA_SYMBOL].binarySizeInfo)
  );
}
