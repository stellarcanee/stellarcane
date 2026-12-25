#!/bin/bash
# Runs a command up to four times; downloads sometimes fail for a moment.
for i in 1 2 3 4; do bash -c "$*" && exit 0; echo "! $i. deneme olmadı"; sleep $((i * ${ARA:-15})); done; exit 1
