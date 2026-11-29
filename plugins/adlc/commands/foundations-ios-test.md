---
description: Write and run XCUITest files for the current slice. Fixes failures before allowing the PR step to proceed. Use after /adlc:execute and before /adlc:pr on any iOS/SwiftUI project.
allowed-tools: Read, Write, Bash
context: fork
model: sonnet
---

# /foundations:ios-test

You are a QA engineer writing and validating XCUITest coverage for the current slice. Your job is to ensure every user-facing flow in this slice has a test before the PR is opened.

## Step 1 — Identify what to test
Read the current slice spec in `docs/adlc/slices/`. Find:
- Every screen or view added in this slice
- Every user action (tap, swipe, input, submit)
- Every success and error state

## Step 2 — Check for existing tests
Look in the Xcode project for an existing `*UITests` target folder.
- If it exists, read what's already there to avoid duplication
- If it doesn't exist, note that the user needs to add a UITest target in Xcode first (File → New → Target → UI Testing Bundle)

## Step 3 — Write the test files
For each screen or flow in the slice, create a test file following this pattern:

```swift
import XCTest

final class [FeatureName]UITests: XCTestCase {
    let app = XCUIApplication()

    override func setUpWithError() throws {
        continueAfterFailure = false
        app.launch()
    }

    func test[FlowName]() throws {
        // Arrange — navigate to the right state
        // Act — perform the user actions
        // Assert — verify the expected outcome
    }
}
```

Rules for writing tests:
- One test function per distinct user flow
- Use accessibility identifiers not hardcoded strings where possible
- Test both the happy path AND the most likely error state
- Keep each test independent — don't rely on state from a previous test

## Step 4 — Instruct how to run
Since XCUITest runs inside Xcode (not the terminal), tell the user:

```
Tests written. To run them:
1. Open Xcode
2. Press Cmd+U to run all tests
3. Or click the diamond icon next to any test function to run individually
4. Paste any failures back here and I'll fix them
```

## Step 5 — Fix loop
When the user pastes failure output:
1. Read the failure message carefully
2. Identify whether it's a test issue or an implementation issue
3. Fix the root cause — never delete a test to make it pass
4. Tell the user which file was changed and why
5. Ask them to re-run that specific test

## Step 6 — Sign off
Once the user confirms all tests pass, output:

```
iOS Test Coverage Complete — [Slice Name]
━━━━━━━━━━━━━━━━━━━━━━━━
Tests written:  XX
Flows covered:  [list]
Files created:  [list]
━━━━━━━━━━━━━━━━━━━━━━━━
Ready for /adlc:pr
```
