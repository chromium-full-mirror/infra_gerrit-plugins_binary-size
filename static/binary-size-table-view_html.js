// Copyright 2021 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

export const binarySizeTableViewTemplate = Polymer.html`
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
          <template is="dom-if" if="[[_checkGreaterThan(row.tryBudget, row.trySize)]]">
            <td class="size, surplus">
              [[_humanByteSizeRemainingBudget(row.tryBudget, row.trySize)]]
            </td>
          </template>
          <template is="dom-if" if="[[_checkLessThanEqualTo(row.tryBudget, row.trySize)]]">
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
