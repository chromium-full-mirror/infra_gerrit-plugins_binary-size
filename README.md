# Buildbucket Plugin for Gerrit

```
ln -s /path/to/buildbucket-plugin plugins/buildbucket
NO_BUCKD=1 buck build plugins/buildbucket && \
  cp buck-out/gen/plugins/buildbucket/buildbucket.jar ../gerrit_testsite/plugins/ && \
  ../gerrit_testsite/bin/gerrit.sh restart
```
