#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
dest=$(mktemp -d)
cp *.js *.mjs *.webp *.css index.html package*.json "$dest"
cp -R public "$dest/"
ln -s "$(realpath node_modules)" "$dest/node_modules"
cd "$dest"
echo 'export default {projectId:"demo-rosy",apiKey:"fake-demo-key",appId:"demo-rosy"};' >firebase-config.js
sed -i '1i import {connectFirestoreEmulator} from "firebase/firestore";' cloud.js
sed -i '/const sync = await startSync/i\    connectFirestoreEmulator(getFirestore(app),"127.0.0.1",8897,{mockUserToken:{sub:uid}});' cloud.js
npm run build
python -m http.server 4181 --bind 127.0.0.1 --directory dist
