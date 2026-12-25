# Contributing to Just Select

For bug reports, include the command, macOS and Raycast versions, CLI version and a minimal example using invented text.
Remove private messages, clipboard contents, account details and local paths from screenshots and diagnostics.

## Pull requests

Please open an issue before starting a large change so we can agree on the approach.
Keep each pull request focused, explain why the change is useful and list the checks you ran.
Add a regression test in `tests/` for bug fixes when possible.

AI-assisted contributions are welcome. Review every change and test it yourself before submitting.
Run the checks below and make sure they pass. Mention any manual checks you couldn't run.
The maintainer decides which changes to merge. Some proposals may fall outside the project's scope.

## Development

Run `npm ci` after cloning. Run `npm run build` to generate Raycast types and write the bundle to `dist/`.
Then run `npm run typecheck`, `npm test` and `npx eslint src tests`. Unit tests use fixtures only.
For Raycast Store validation, run `npm run lint`. This also checks the author against Raycast's public usernames.
Keep the extension name `just-select` stable so local data and hotkey assignments stay associated with it.

## Manual verification

Use non-sensitive samples. The following checks require a Mac with Raycast and the relevant signed-in tools.

- [ ] Check Setup with a missing tool and with a signed-out tool. Verify the first action helps in each case.
- [ ] Recheck a red item with ⌘R after fixing it. Verify Languages and the optional Slack row.
- [ ] With Accessibility off and the clipboard empty, check the System Settings action. Grant access and retry.
- [ ] Translate a selection in Chrome, Slack, VS Code and Notes. Check that the previous clipboard is restored.
- [ ] Run with no selection and a known clipboard. Verify the notice, source and fallback-off behavior.
- [ ] Translate between Japanese and English both ways. Change target, tone and mode while a response is arriving.
- [ ] Run all four modes with both Claude Code and Codex. Verify copy, paste, cancellation and regeneration.
- [ ] Proofread an English draft with an article error. Check tags and counts in Mistakes, then regenerate.
- [ ] Try a lowercase instruction and one asking for headings. Confirm the structured result is preserved.
- [ ] Continue a conversation from History. Check saved words, duplicate counts, sorting, speech and deletion.
- [ ] Capture wrapped text and open the screenshot from History. Try Esc and repeat with History off.
- [ ] Copy a Slack reply link and use the selection hotkey. Check for the parent and all replies in order.
