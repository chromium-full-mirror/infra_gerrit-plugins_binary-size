// Copyright 2017 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

package com.googlesource.chromium.plugins.binarysize;

import com.google.gerrit.extensions.annotations.PluginName;
import com.google.gerrit.extensions.restapi.Response;
import com.google.gerrit.extensions.restapi.RestReadView;
import com.google.gerrit.server.config.PluginConfigFactory;
import com.google.gerrit.server.project.NoSuchProjectException;
import com.google.gerrit.server.project.ProjectResource;
import com.google.gson.annotations.SerializedName;
import com.google.inject.Inject;
import com.google.inject.Singleton;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.eclipse.jgit.lib.Config;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Singleton
class GetConfig implements RestReadView<ProjectResource> {
  private static final Logger LOG = LoggerFactory.getLogger(GetConfig.class);
  private final PluginConfigFactory config;
  private final String pluginName;

  @Inject
  GetConfig(PluginConfigFactory config, @PluginName String pluginName) {
    this.config = config;
    this.pluginName = pluginName;
  }

  @Override
  public Response<BinarySizeConfig> apply(ProjectResource project) throws NoSuchProjectException {
    LOG.info("Getting config for {}...", project.getName());
    Config cfg = config.getProjectPluginConfigWithInheritance(project.getNameKey(), pluginName);
    LOG.info("Found sections: {}", cfg.getSections());

    BinarySizeConfig result = new BinarySizeConfig();
    result.gitHost = cfg.getString("host", null, "git");
    result.gerritHost = cfg.getString("host", null, "gerrit");

    Set<String> builderSections = cfg.getSubsections("builder");
    for (String tryBuilder : builderSections) {
      String ciBuilder = cfg.getString("builder", tryBuilder, "base");
      LOG.info("Found builder '{}' with base '{}'", tryBuilder, ciBuilder);
      String ciBuilderRepo = cfg.getString("builder", tryBuilder, "baseRepo");
      String ciBuilderGitHost = cfg.getString("builder", tryBuilder, "baseGitHost");
      BuilderPair pair = new BuilderPair();
      if (ciBuilderRepo != null) {
        LOG.info("on baseRepo '{}'", ciBuilderRepo);
        pair.ciBuilderRepo = ciBuilderRepo;
      }
      if (ciBuilderGitHost != null) {
        LOG.info("on baseGitHost '{}'", ciBuilderGitHost);
        pair.ciBuilderGitHost = ciBuilderGitHost;
      }
      String[] tryParts = tryBuilder.split("/", 2);
      if (tryParts.length != 2) {
        LOG.info("Invalid try builder config for "
                + project.getName()
                + ". "
                + "Expected format is bucket/builder, got: "
                + tryBuilder);
        return Response.withStatusCode(409, new BinarySizeConfig());
      }
      pair.tryBucket = tryParts[0];
      pair.tryBuilder = tryParts[1];
      String[] ciParts = ciBuilder.split("/", 2);
      if (ciParts.length != 2) {
        LOG.info("Invalid CI builder config for "
                + project.getName()
                + ". "
                + "Expected format is bucket/builder, got: "
                + ciBuilder);
        return Response.withStatusCode(409, new BinarySizeConfig());
      }
      pair.ciBucket = ciParts[0];
      pair.ciBuilder = ciParts[1];
      result.builders.add(pair);
    }

    result.creepExemptionLabel = cfg.getString("labels", null, "creepExemption");

    return Response.ok(result);
  }

  static class BinarySizeConfig {
    @SerializedName("gitHost")
    String gitHost;

    @SerializedName("gerritHost")
    String gerritHost;

    @SerializedName("builders")
    List<BuilderPair> builders = new ArrayList<>();

    @SerializedName("creepExemptionLabel")
    String creepExemptionLabel;
  }

  static class BuilderPair {
    @SerializedName("tryBucket")
    String tryBucket;

    @SerializedName("tryBuilder")
    String tryBuilder;

    @SerializedName("ciBucket")
    String ciBucket;

    @SerializedName("ciBuilder")
    String ciBuilder;

    @SerializedName("ciBuilderRepo")
    String ciBuilderRepo;

    @SerializedName("ciBuilderGitHost")
    String ciBuilderGitHost;
  }
}
