// Copyright 2021 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

export class BinarySizeTable extends Polymer.Element {
  static get template() {
    return Polymer.html`
      <style>
        table {
          border-collapse: collapse;
        }
        th {
          padding: .2em .4em;
          text-align: center;
        }
        td {
          white-space: normal;
          word-break: break-word;
          padding: .2em .4em;
          border-top: 1px solid var(--border-color);
        }
        td.size {
          text-align: right;
        }
        td.surplus {
          color: var(--positive-green-text-color);
        }
        td.deficit {
          color: var(--negative-red-text-color);
        }
        a {
          color: var(--link-color);
          text-decoration: none;
        }
        a:hover {
          text-decoration: underline;
        }
      </style>
      <table>
        <tr>
          <th>Size before</th>
          <th>Size after</th>
          <th colspan="2">Size delta</th>
          <template is="dom-if" if="[[binarySizeInfo.showCreepBudgets]]">
            <th>Creep budget</th>
          </template>
          <template is="dom-if" if="[[binarySizeInfo.showBudgets]]">
            <th colspan="2">Budget info</th>
          </template>
          <th>File</th>
          <th>Builder</td>
        </tr>
        <template is="dom-repeat" items="[[binarySizeInfo.rows]]" as="row">
          <tr>
            <td class="size" title="[[row.ciSize]] B">
              <a href="[[row.ciUrl]]" target="blank">[[_humanByteSize(row.ciSize)]]</a>
            </td>
            <td class="size" title="[[row.trySize]] B">
              <a href="[[row.tryUrl]]" target="blank">[[_humanByteSize(row.trySize)]]</a>
            </td>
            <template is="dom-if" if="[[!row.creepExceeded]]">
              <td class="size" title="[[_subtract(row.trySize, row.ciSize)]] B">
                [[_humanByteSizeDelta(row.ciSize, row.trySize)]]
              </td>
            </template>
            <template is="dom-if" if="[[row.creepExceeded]]">
              <td class="size, deficit" title="[[_subtract(row.trySize, row.ciSize)]] B">
                [[_humanByteSizeDelta(row.ciSize, row.trySize)]]
              </td>
            </template>
            <td class="size">
              [[_percentSizeDelta(row.ciSize, row.trySize)]]
            </td>
            <template is="dom-if" if="[[binarySizeInfo.showCreepBudgets]]">
              <td class="size" title="[[row.tryCreepBudget]] B">
                [[_humanByteSize(row.tryCreepBudget)]]
              </td>
            </template>
            <template is="dom-if" if="[[binarySizeInfo.showBudgets]]">
              <td class="size" title="[[row.tryBudget]] B">
                <a href="[[row.ownerUrl]]" target="blank">[[_humanByteSize(row.tryBudget)]]</a>
              </td>
              <template is="dom-if" if="[[!row.budgetExceeded]]">
                <td class="size, surplus">
                  [[_humanByteSizeRemainingBudget(row.tryBudget, row.trySize)]]
                </td>
              </template>
              <template is="dom-if" if="[[row.budgetExceeded]]">
                <td class="size, deficit">
                  [[_humanByteSizeRemainingBudget(row.tryBudget, row.trySize)]]
                </td>
              </template>
            </template>
            <td>[[row.binary]]</td>
            <td>[[row.builder]]</td>
          </tr>
        </template>
      </table>
    `;
  }

  static get is() {
    return 'binary-size-table';
  }

  static get properties() {
    return {
      binarySizeInfo: Object,
    };
  }

  constructor(binarySizeInfo) {
    super();
    this.binarySizeInfo = binarySizeInfo;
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
}

customElements.define(BinarySizeTable.is, BinarySizeTable);
