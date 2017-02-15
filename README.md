# Buildbucket Plugin for Gerrit

## Usage

This relies on a `buildbucket.config` file present in `refs/meta/config` in
`All-Projects` to specify the Gerrit and Git hostnames as well as for specifying
builders available to all projects. An example buildbucket.config is below:

```
[host]
  git = "chromium.googlesource.com"
  gerrit = "chromium-review.googlesource.com"

[builder "chromium.buildbucket.swarming:infra_presubmit"]
  category =
[builder "chromium.buildbucket.swarming:infra_linux64"]
  category =
[builder "chromium.buildbucket.swarming:infra_mac"]
  category =
[builder "chromium.buildbucket.swarming:infra_win"]
  category =
[builder "tryserver.infra:Infra Presubmit"]
  category =
[builder "tryserver.infra:Infra Linux Trusty 64 Tester"]
  category =
[builder "tryserver.infra:Infra Linux Precise 32 Tester"]
  category =
[builder "tryserver.infra:Infra Mac Tester"]
  category =
[builder "tryserver.infra:Infra Win Tester"]
  category =
```

NOTE: The empty category field **must** be present.

An example `project.config` is below:

```
[plugin "buildbucket"]
  bucket = tryserver.infra
  bucket = chromium.buildbucket.swarming
```

This allows administrators to restrict the display of builders according to
project.

All changes to these files are instantly reflected. There is no caching period
or need to restart the server.

## Development

### To use with the local testsite

```
ln -s /path/to/buildbucket-plugin plugins/buildbucket
bazel build plugins/buildbucket && \
  rm -rf ../gerrit_testsite/plugins/buildbucket.jar && \
  cp bazel-genfiles/plugins/buildbucket/buildbucket.jar ../gerrit_testsite/plugins/ && \
  ../gerrit_testsite/bin/gerrit.sh restart
```

### To use with the polygerrit-ui server against live data

```
mkdir -p polygerrit-ui/app/plugins/buildbucket
ln -s /path/to/buildbucket-plugin/src/main/resources/static polygerrit-ui/app/plugins/buildbucket/static
./polygerrit-ui/run-server.sh -host chromium-review.googlesource.com
```

You will also need to edit `_computeBuildTags` to use the constant hostname
`chromium-review.googlesource.com` instead of `window.location.hostname`.

### Testing

```
# Install dependencies.
npm install -g bower
npm install -g web-component-tester
cd test/
bower install

# Run the tests from the directory root.
cd ../
wct
```

Note: Testing is disabled for Safari due to
[this issue](https://github.com/Polymer/web-component-tester/issues/411).
