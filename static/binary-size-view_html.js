// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

export const binarySizeViewTemplate = Polymer.html`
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
    table {
      border-collapse: collapse;
    }
    th {
      padding: .2em .4em;
      text-align: center;
    }
    td {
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
  <template is="dom-if" if="[[_binarySizeInfo.length]]">
    <div class="header container">
      <div class="container">
        <h3 class="label">Binary size changes</h3>
        <div class="update">[[_statusString]]</div>
      </div>
    </div>
    <section class="builds">
      <table>
        <tr>
          <th>Size before</th>
          <th>Size after</th>
          <th colspan="2">Size delta</th>
          <template is="dom-if" if="[[_showBudgets]]">
            <th colspan="2">Budget info</th>
          </template>
          <th>File</th>
          <th>Builder</td>
        </tr>
        <template is="dom-repeat" items="[[_binarySizeInfo]]" as="row">
          <tr>
            <td class="size" title="[[row.ciSize]] B">
              <a href="[[row.ciUrl]]" target="blank">[[_humanByteSize(row.ciSize)]]</a>
            </td>
            <td class="size" title="[[row.trySize]] B">
              <a href="[[row.tryUrl]]" target="blank">[[_humanByteSize(row.trySize)]]</a>
            </td>
            <td class="size" title="[[_subtract(row.trySize, row.ciSize)]] B">
              [[_humanByteSizeDelta(row.ciSize, row.trySize)]]
            </td>
            <td class="size">
              [[_percentSizeDelta(row.ciSize, row.trySize)]]
            </td>
            <template is="dom-if" if="[[_showBudgets]]">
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
    </section>
  </template>
`;
