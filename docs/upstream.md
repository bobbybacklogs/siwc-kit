# Upstream reuse

Inspected the actual DevKit source and license before implementation. Its
@siwc/local and @siwc/react packages are private local workspaces in the source
repository. Depending on guessed npm publications would make this starter fail.

The kit vendors both package trees and the assets/notices they use. It compiles
them directly using their unchanged tsconfig files and the upstream base config.
The kit's build-assets script supplies assets and original notices. It does not
run the upstream workspace build scripts or ship the unrelated Paste Perfect app.

The kit adds:

- createLocalChatGPT: supplies sendHostId:true and an available callback port.
- createElectronEncryption: a structural safeStorage adapter following the
  DevKit's Electron adapter pattern, including refusal of Linux basic_text.
- A focused Electron/React app with no native clipboard or Accessibility helper.
- A generator that packs the compiled kit with its licenses and assets, and
  installs repo-local agent instructions in the new app.

Upstream test files run unchanged against their compiled local package. All
original files are hashed in vendor/UPSTREAM.json. Generated dist directories
are excluded from those source hashes. No OAuth or refresh logic was rewritten.

To update, inspect the candidate upstream commit and license, replace the source
snapshot deliberately, regenerate its hashes, review dependency changes and
notices, then run all kit and standalone-starter checks. Do not update the hash
record merely to make a failing vendor check pass. Previously generated projects
pin their archive: explicitly replace it, reinstall and retest to adopt an update.
