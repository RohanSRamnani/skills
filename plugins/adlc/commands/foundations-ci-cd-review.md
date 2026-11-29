---
description: Review or generate CI/CD pipeline config. Works with GitHub Actions, Vercel, Railway, or manual deploy scripts.
disable-model-invocation: false
---

# /foundations:ci-cd-review

Review existing CI/CD setup or generate a new one.

## If CI/CD exists
Scan for `.github/workflows/`, `vercel.json`, `railway.json`, `Dockerfile`, etc.
Review and report:
- What runs on push to main?
- What runs on PRs?
- Is there a deploy step?
- Are secrets properly referenced (not hardcoded)?
- Any obvious gaps (no test step, no lint, etc.)?

## If no CI/CD exists
Ask one question: "Where are you deploying? (Vercel, Railway, Render, Fly.io, self-hosted, not sure yet)"

Then generate a minimal GitHub Actions workflow appropriate for the stack in PROJECT.md:

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup
        # [stack-appropriate setup]
      - name: Install dependencies
        # [stack-appropriate install]
      - name: Lint
        # [stack-appropriate lint]
      - name: Test
        # [stack-appropriate test]
```

Fill in the stack-appropriate commands based on PROJECT.md tech stack.

## Output
Show the config, explain what each step does in plain English, then ask: "Want me to add a deploy step as well?"
