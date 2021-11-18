load("//tools/bzl:plugin.bzl", "gerrit_plugin")

gerrit_plugin(
    name = "binary-size",
    srcs = glob(["src/main/**/*.java"]),
    manifest_entries = [
        "Gerrit-PluginName: binary-size",
        "Gerrit-Module: com.googlesource.chromium.plugins.binarysize.BinarySizeModule",
        "Implementation-Title: Binary Size plugin",
    ],
    resources = glob(include = [
        "src/main/**/*",
        "web/**/*",
    ]),
)
