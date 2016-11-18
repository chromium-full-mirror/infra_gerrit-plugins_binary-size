load('//tools/bzl:plugin.bzl', 'gerrit_plugin')

gerrit_plugin(
  name = 'buildbucket',
  srcs = glob(['src/main/java/**/*.java']),
  resources = glob(['src/main/**/*']),
  manifest_entries = [
    'Gerrit-PluginName: buildbucket',
    'Gerrit-Module: com.googlesource.chromium.plugins.buildbucket.BuildBucketModule',
    'Implementation-Title: Buildbucket plugin',
  ],
)
