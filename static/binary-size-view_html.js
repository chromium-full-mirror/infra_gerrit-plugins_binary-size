// Copyright 2021 The Chromium Authors. All rights reserved.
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
  </style>
  <template is="dom-if" if="[[_binarySizeInfo.length]]">
    <div class="header container">
      <div class="container">
        <h3 class="label">Binary size changes</h3>
        <div class="update">[[_statusString]]</div>
      </div>
    </div>
    <section class="builds">
      <binary-size-table-view
          binary-size-info="[[_binarySizeInfo]]"
          show-budgets="[[_showBudgets]]"></binary-size-table-view>
    </section>
  </template>
`;
