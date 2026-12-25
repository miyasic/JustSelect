# Just Select

Select text in a Mac app and press a hotkey to translate, proofread, rephrase or explain it in Raycast.
Just Select is a [Raycast](https://www.raycast.com/) extension that uses your signed-in Claude Code, Codex or Antigravity CLI.
No separate API key or Raycast AI subscription is required.

https://github.com/user-attachments/assets/251aed54-e0ac-42f8-92d7-ae763c4dd6d6

*The demo uses custom hotkeys for translation (Hyper + T), proofreading (Hyper + R) and screenshots (Hyper + S). Assign your own in Raycast Settings → Extensions → Just Select.*

## What you can do

| Raycast command | Use it to |
| --- | --- |
| **Translate Selection** | Translate in either direction between your preferred languages and compare alternative phrasings. |
| **Proofread Selection** | Correct a draft and see what changed and why. |
| **Rephrase Selection** | Adjust the tone of a message while keeping it in the original language. |
| **Explain Selection** | Understand an unfamiliar expression in context and ask follow-up questions. |

You can also translate a screenshot or the clipboard, listen to pronunciations, and review saved words and recurring mistakes.

## Install locally

You'll need macOS, Raycast, Git, Node.js 22.22.2 or later, and npm.
Install [Claude Code](https://code.claude.com/docs/en/setup), [Codex](https://developers.openai.com/codex/cli/) or [Antigravity CLI](https://antigravity.google/docs/install/?tab=cli),
then run `claude`, `codex` or `agy login` in Terminal to sign in.

```sh
git clone https://github.com/miyasic/just-select.git
cd just-select
npm ci
npm run dev
```

Keep the development server running while you try the extension. Open **Just Select Setup** in Raycast
to check sign-in, permissions and languages. The sign-in check makes a short request that counts toward your plan.

If `npm ci` warns that it skipped install scripts for `esbuild` or `fsevents`, run `npm test` and `npm run build` to check your installation.

## Try it

1. In Notes, select a sentence and run **Translate Selection** in Raycast.
2. Compare the translation with the original. Press **⌘L** to change the target language or **⌘T** to try a different tone.
3. Press **⌘↵** to copy the main result or **↵** to paste it back into Notes.

### Useful shortcuts

| In the result view | Action |
| --- | --- |
| **⌘1** or **⌘2** | Copy an alternative when available |
| **⌘J** | Ask a follow-up about the result |
| **⌘⇧P** | Hear the foreign-language text aloud |
| **⌘⇧1** | Save the first suggested expression to your vocabulary |
| **⌘K** | Browse all actions |

## Privacy

Your CLI sends the text you process to its AI provider. If Raycast can't read a selection, Just Select
uses the clipboard by default. Turn off **When Nothing Is Selected** to disable this fallback.
History, vocabulary and corrections are stored on your Mac. Antigravity may also save its own conversations.
Screenshot translation uses Apple Vision on your Mac and sends the recognized text to the CLI.
With History enabled, the screenshot is also saved locally.

## Support

If Just Select saves you time, give it a star on GitHub or support my work through GitHub Sponsors.

<a href="https://github.com/miyasic/just-select"><img src="docs/star.svg" width="196" height="52" align="middle" alt="Star on GitHub"></a> &ensp;<a href="https://github.com/sponsors/miyasic"><img src="docs/sponsor.svg" width="224" height="52" align="middle" alt="Support Just Select"></a>

[User guide](docs/guide.md) · [Preferences](docs/guide.md#preferences) · [Data and permissions](docs/guide.md#data-and-permissions) · [Troubleshooting](docs/guide.md#troubleshooting) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
