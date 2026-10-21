# Working on SIWC Kit

Read skills/siwc-kit/SKILL.md for integration decisions. The public package is
@cass/siwc-kit; it is currently local, not published on npm.

Keep the vendored DevKit files unchanged. vendor/UPSTREAM.json records the exact
commit and hashes. Add behavior in src/ or the starter, and upgrade the vendor
snapshot deliberately. Preserve the noncommercial license and third-party notices.

Run npm test, npm run vendor:check, and npm run test:starter after changing the
runtime, exports, generator or starter. Tests use synthetic credentials; never
read a user's existing ChatGPT or Codex credential files for validation.

For the Python wrapper/stdio bridge, use a virtual environment to install
python/ and run python -m unittest discover -s python/tests -v. Run
npm run test:python-starter for a clean generated Python install. Keep token
transport private to the inherited pipes; never log raw bridge messages.
