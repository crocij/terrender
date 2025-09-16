#!/bin/bash 

SCRIPT=$(readlink -f "$0")
SCRIPTPATH=$(dirname "$SCRIPT")
export NODE_OPTIONS=--openssl-legacy-provider

cd $SCRIPTPATH/drawing
npx webpack
cd ..

cd $SCRIPTPATH/expert
npx webpack
cd ..

cd $SCRIPTPATH/default
npx webpack
cd ..

cd $SCRIPTPATH/layerswitcher
npx webpack
cd ..