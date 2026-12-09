# Project rules

- Keep the password-only admin UI gate ahead of customer authentication and profile loading; admin navigation must not depend on a customer session. Server-side authorization remains separate and required.
- Hydrate local admin state independently of customer auth and never sync admin profile overrides into a cached customer account.
- Keep isolated gate regression tests in `src/test` using Bun module mocks; never place tests in the file-based routes directory.