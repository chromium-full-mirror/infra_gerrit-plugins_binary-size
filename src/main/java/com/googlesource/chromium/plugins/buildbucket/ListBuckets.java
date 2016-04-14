// Copyright 2016 The Chromium Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

package com.googlesource.chromium.plugins.buildbucket;

import com.google.gerrit.extensions.annotations.PluginName;
import com.google.gerrit.extensions.annotations.RequiresCapability;
import com.google.gerrit.extensions.restapi.RestReadView;
import com.google.gerrit.server.config.PluginConfigFactory;
import com.google.gerrit.server.project.NoSuchProjectException;
import com.google.gerrit.server.project.ProjectResource;
import com.google.inject.Inject;
import com.google.inject.Singleton;

import org.eclipse.jgit.lib.Config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

@RequiresCapability("list")
@Singleton
class ListBuckets implements RestReadView<ProjectResource> {
  private static final Logger LOG = LoggerFactory.getLogger(ListBuckets.class);
  private static final String BUILDER_CATEGORY = "builder";
  private final PluginConfigFactory config;
  private final String pluginName;

  @Inject
  ListBuckets(PluginConfigFactory config, @PluginName String pluginName) {
    this.config = config;
    this.pluginName = pluginName;
  }

  @Override
  public Result apply(ProjectResource project) throws NoSuchProjectException {
    LOG.info("Listing buckets for " + project.getName() + "...");

    String[] bucketList = config.getFromProjectConfigWithInheritance(project.getNameKey(),
        pluginName).getStringList("bucket");
    Set<String> buckets = new HashSet<>(Arrays.asList(bucketList));
    for (String bucket : buckets) {
      LOG.info("Found bucket: " + bucket);
    }

    Config pluginConfig = config.getProjectPluginConfigWithInheritance(project.getNameKey(),
        pluginName);
    Map<String, Bucket> nameToBucket = new HashMap<>();
    Set<String> subsections = pluginConfig.getSubsections(BUILDER_CATEGORY);
    for (String subsection : subsections) {
      LOG.info("Found subsection: " + subsection);
      String[] components = subsection.split(":", 2);
      if (components.length != 2) {
        LOG.error(String.format(
            "From project %s: Subsection \"%s\" does not contain `:` delimiter.",
            project.getName(), subsection));
        continue;
      }

      String bucketName = components[0];
      if (!buckets.contains(bucketName)) {
        LOG.info(String.format(
            "From project %s: Excluding subsection \"%s\" since it does not match any buckets.",
            project.getName(), subsection));
        continue;
      }

      Bucket bucket = nameToBucket.get(bucketName);
      if (bucket == null) {
        bucket = new Bucket(bucketName);
        nameToBucket.put(bucketName, bucket);
      }

      bucket.addBuilder(components[1],
          pluginConfig.getString(BUILDER_CATEGORY, subsection, "category"));
    }

    Result result = new Result();
    result.buckets.addAll(nameToBucket.values());
    return result;
  }

  static class Result {
    List<Bucket> buckets = new ArrayList<>();
  }

  static class Bucket {
    static class Builder {
      private String name;
      private String category;

      Builder(String name, String category) {
        this.name = name;
        this.category = category;
      }
    }

    private String name;
    private Set<Builder> builders;

    Bucket(String name) {
      this.name = name;
      this.builders = new LinkedHashSet<>();
    }

    void addBuilder(String name, String category) {
      builders.add(new Builder(name, category));
    }
  }
}
