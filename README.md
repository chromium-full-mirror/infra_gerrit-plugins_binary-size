# Buildbucket Plugin for Gerrit

## To use with the local testsite

```
ln -s /path/to/buildbucket-plugin plugins/buildbucket
NO_BUCKD=1 buck build plugins/buildbucket && \
  cp buck-out/gen/plugins/buildbucket/buildbucket.jar ../gerrit_testsite/plugins/ && \
  ../gerrit_testsite/bin/gerrit.sh restart
```

## To use with the polygerrit-ui server against live data

```
mkdir -p polygerrit-ui/app/plugins/buildbucket
ln -s /path/to/buildbucket-plugin/src/main/resources/static polygerrit-ui/app/plugins/buildbucket/static
./polygerrit-ui/run-server.sh -host chromium-review.googlesource.com
```

You will also need to edit `_computeBuildTags` to use the constant hostname
`chromium-review.googlesource.com` instead of `window.location.hostname`.

## Testing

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
