# Verification boundaries

Validated on macOS on October 21, 2026: all 61 unit/regression tests passed;
the generated standalone app installed, typechecked and built; the bundled skill
passed its frontmatter validator. An actual Electron launch verified the renderer,
preload bridge, disconnected state, disabled inference and rejected invalid
commands. Live OAuth, OS credential encryption and inference have not been tested
with a real account. The desktop check can be rerun with npm run test:desktop.

Automated kit tests use synthetic credentials, local callback listeners and
mocked remote responses. They cover upstream OAuth/identity verification,
credential encryption and preservation, refresh rotation/recovery, model
discovery errors, stream success/failure and cancellation. Kit tests add host-ID
defaults, the OS adapter's fail-closed behavior, IPC validation, and generator
overwrite/portability checks.

The standalone check generates a disposable app, installs dependencies from its
bundled kit archive, typechecks it and builds renderer/main/preload. This checks
archive exports, asset paths, license inclusion and independence from the kit
checkout. It runs normal dependency installation scripts, including Electron's
binary download. It does not sign in, infer, or establish model entitlement.

Before distributing an application, interactively verify:

1. Sign in in the system browser; cancel and retry; restart with saved state.
2. Decline plan permission, then explicitly enable it from the connection card.
3. Discover models and complete a request; cancel another request.
4. Add and switch accounts without stale model choices or output.
5. Disconnect, including the unconfirmed-revocation message on network failure.
6. OS credential encryption on every supported OS, including unavailable storage.

Signing, notarization, installers, auto-updates and production binary hardening
are outside this starter. Preserve notices from the exact Electron/Chromium
binary when distributing one.


## Python layer verification

Version 0.2.0 adds 11 Python tests using the actual Node subprocess, ephemeral
Fernet keys and mocked network responses. They passed on macOS: credential
migration and reopen, unavailable keyrings, key reuse and lost keys, model
discovery, streaming completion/failure, cross-thread cancellation, callback
reentry rejection, timeout cancellation, process cleanup, and sign-out with
unconfirmed remote revocation. No real OAuth or inference requests were made.

The Python package builds as a wheel and source distribution. The standalone
Python check installs the package and Node archive into a fresh environment,
checks disconnected status, and generates another app using only that installed
archive. Actual OS-keyring operations and real-account sign-in remain unverified.
