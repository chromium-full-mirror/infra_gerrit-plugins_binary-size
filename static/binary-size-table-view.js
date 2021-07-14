// Copyright 2021 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import {binarySizeTableViewTemplate} from './binary-size-table-view_html.js';

export class BinarySizeTableView extends Polymer.Element {
  static get template() {
    return binarySizeTableViewTemplate;
  }

  static get is() {
    return 'binary-size-table-view';
  }

  static get properties() {
    return {
      binarySizeInfo: {
        type: Array,
        value() { return []; },
      },
      showBudgets: {
        type: Boolean,
        value: false,
      },
    };
  }

  constructor(binarySizeInfo, showBudgets) {
    super();
    this.binarySizeInfo = binarySizeInfo;
    this.showBudgets = showBudgets;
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

customElements.define(BinarySizeTableView.is, BinarySizeTableView);
