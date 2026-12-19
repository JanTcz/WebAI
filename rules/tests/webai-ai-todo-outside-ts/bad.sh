#!/bin/sh
set -eu
# FIXME this only works on the lab
helm upgrade webai deploy/chart
