load("@npm//@bazel/rollup:index.bzl", "rollup_bundle")
load("//tools/bzl:js.bzl", "polygerrit_plugin")

rollup_bundle(
    name = "binary-size-bundle",
    srcs = glob(["static/*.js"]),
    entry_point = "static/binary-size.js",
    rollup_bin = "//tools/node_tools:rollup-bin",
    sourcemap = "hidden",
    deps = [
        "@tools_npm//rollup-plugin-node-resolve",
    ],
)

polygerrit_plugin(
    name = "binary-size_ui",
    app = "binary-size-bundle.js",
    plugin_name = "binary-size",
)
