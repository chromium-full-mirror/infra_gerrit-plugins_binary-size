// Copyright 2017 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

package com.googlesource.chromium.plugins.buildbucket;

import com.google.gerrit.extensions.annotations.PluginName;
import com.google.gerrit.extensions.restapi.RestReadView;
import com.google.gerrit.server.config.PluginConfigFactory;
import com.google.gerrit.server.project.NoSuchProjectException;
import com.google.gerrit.server.project.ProjectResource;
import com.google.inject.Inject;
import com.google.inject.Singleton;

import org.eclipse.jgit.lib.Config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Singleton
class GetConfig implements RestReadView<ProjectResource> {
  private static final Logger LOG = LoggerFactory.getLogger(ListBuckets.class);
  private static final String HOST_SECTION = "host";
  private static final String GIT = "git";
  private static final String GERRIT = "gerrit";
  private final PluginConfigFactory config;
  private final String pluginName;

  @Inject
  GetConfig(PluginConfigFactory config, @PluginName String pluginName) {
    this.config = config;
    this.pluginName = pluginName;
  }

  @Override
  public Result apply(ProjectResource project) throws NoSuchProjectException {
    LOG.info("Getting config for " + project.getName() + "...");
    Config pluginConfig = config.getProjectPluginConfigWithInheritance(project.getNameKey(),
        pluginName);
    LOG.info("Found sections: " + pluginConfig.getSections());

    Result result = new Result();
    result.gitHost = pluginConfig.getString(HOST_SECTION, null, GIT);
    result.gerritHost = pluginConfig.getString(HOST_SECTION, null, GERRIT);
    return result;
  }

  static class Result {
    String gitHost;
    String gerritHost;
  }
}
