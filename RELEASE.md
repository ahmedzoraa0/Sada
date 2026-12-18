# Local verification and release

Use Node 24, npm ci, npm run lint, npm run check, npm test, npx playwright install chromium, npm run browser and npm run build. Set SADA_BROWSER to a compatible Chromium executable to test a local browser. The browser test uses a temporary profile and an extension copy with loopback permission for the test fixture. The test manifest is excluded from the package.

The version is read from Sada/manifest.json. Review the ZIP, verify the checksum and complete the hardware checks in QA-AR.md before approving publication. A pushed vX.Y.Z tag must match the manifest. For the approved 1.0.1 release only, the exact main commit title Release Sada v1.0.1 can also create the matching tag after verification. Normal branch pushes and manual checks never publish. An existing asset with different bytes stops the job for review.
