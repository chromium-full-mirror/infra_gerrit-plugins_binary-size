// Copyright 2017 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

package com.googlesource.chromium.plugins.buildbucket;

import com.google.gerrit.extensions.annotations.PluginName;
import com.google.gerrit.extensions.restapi.RestReadView;
import com.google.gerrit.server.config.PluginConfigFactory;
import com.google.gerrit.server.project.NoSuchProjectException;
import com.google.gerrit.server.project.ProjectResource;
import com.google.gson.annotations.SerializedName;
import com.google.inject.Inject;
import com.google.inject.Singleton;

import org.eclipse.jgit.lib.Config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;

@Singleton
class GetConfig implements RestReadView<ProjectResource> {
  private static final Logger LOG = LoggerFactory.getLogger(GetConfig.class);
  private static final String HOST_SECTION = "host";
  private static final String GIT = "git";
  private static final String GERRIT = "gerrit";
  private static final String BUCKET_SECTION = "bucket";
  private static final String BUILDER_KEY = "builder";
  private final PluginConfigFactory config;
  private final String pluginName;

  @Inject
  GetConfig(PluginConfigFactory config, @PluginName String pluginName) {
    this.config = config;
    this.pluginName = pluginName;
  }

  @Override
  public BuildBucketConfig apply(ProjectResource project) throws NoSuchProjectException {
    LOG.info("Getting config for " + project.getName() + "...");
    Config cfg = config.getProjectPluginConfigWithInheritance(
        project.getNameKey(), pluginName);
    LOG.info("Found sections: " + cfg.getSections());

    BuildBucketConfig result = new BuildBucketConfig();
    result.gitHost = cfg.getString(HOST_SECTION, null, GIT);
    result.gerritHost = cfg.getString(HOST_SECTION, null, GERRIT);

    Set<String> bucketSections = cfg.getSubsections(BUCKET_SECTION);
    for (String subsection : bucketSections) {
      LOG.info("Found bucket: " + subsection);
      Bucket bucket = new Bucket();
      bucket.name = subsection;
      bucket.builders = new ArrayList<String>(Arrays.asList(
            cfg.getStringList(BUCKET_SECTION, subsection, BUILDER_KEY)));
      result.buckets.add(bucket);
    }

    return result;
  }

  static class BuildBucketConfig {
    @SerializedName("gitHost")
    String gitHost;

    @SerializedName("gerritHost")
    String gerritHost;

    @SerializedName("buckets")
    List<Bucket> buckets = new ArrayList<>();
  }

  static class Bucket {
    @SerializedName("name")
    String name;

    @SerializedName("builders")
    List<String> builders;
  }
}
