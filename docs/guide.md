# Just Select user guide

[Quick start](../README.md) · [Preferences](#preferences) · [Troubleshooting](#troubleshooting)

## Getting started

1. Install [Claude Code](https://code.claude.com/docs/en/setup), [Codex](https://developers.openai.com/codex/cli/) or [Antigravity CLI](https://antigravity.google/docs/install/?tab=cli).
   Run `claude`, `codex` or `agy login` in Terminal and sign in with your account.
2. Install [Raycast for macOS](https://www.raycast.com/), Node.js 22.22.2 or later and npm.
   Run these commands in Terminal to load the extension locally.

   ```sh
   git clone https://github.com/miyasic/just-select.git
   cd just-select
   npm ci
   npm run dev
   ```

   Leave the development server running while you try the commands below. Press Control-C to stop it.
3. Open **Just Select Setup** in Raycast. Work through the red items from the top. Press Return on an item to open
   the relevant settings, guide or sign-in command. Press **⌘R** to check again. The sign-in check sends a short
   request for “OK” using the Fast tier and counts toward your plan. Screen Recording and Slack are optional.
4. Select a sentence in Notes, open Raycast, type **Translate Selection** and press Return.
   If macOS asks for permission, grant access to **Raycast**, reselect the text and run the command again.
5. Once this works, assign hotkeys under **Raycast Settings → Extensions → Just Select**.

## Commands and suggested hotkeys

These shortcuts are optional. To use the examples below, open **Raycast Settings → Keyboard → [Hyper Key](https://manual.raycast.com/hyper-key)** and select **Caps Lock (⇪)**.
Then go to **Extensions → Just Select**, click **Add Hotkey** next to **Translate Selection** and press **Caps Lock + T**.
Raycast shows this as **✦ T**. Repeat for the commands you use most.

| Command | Hotkey | How to use it |
| --- | --- | --- |
| Translate Selection | Hyper + T | Select text or copy a Slack message link. Press ⌘L to choose a new target. |
| Proofread Selection | Hyper + R | Compare your draft with a corrected version and review each change. |
| Rephrase Selection | Hyper + P | Rewrite in the same language. Change tone with ⌘T. |
| Explain Selection | Hyper + E | Get a short explanation, key expressions and context in your language. |
| Translate Screenshot | Hyper + S | Drag to select text on screen. Press Esc to cancel. |
| Add Selected Word to Vocabulary | Hyper + W | Select one line of up to 60 characters to save a meaning and example. |
| Translate Clipboard | — | Translate copied text directly. This command also displays all selection results. |
| Just Select History | — | Search sources and results. Resume a conversation with ⌘J or open a screenshot with ⌘O. |
| Just Select Vocabulary | — | Sort by recency, lookup count or A–Z. Copy, explain or hear an entry. |
| Just Select Mistakes | — | Review frequent corrections over 30 days, 90 days or all time. |
| Just Select Features | — | Browse examples and run commands with Return. Open settings with ⌘⇧,. |
| Just Select Setup | — | Check installed tools, sign-in, permissions, Slack and the resolved language pair. |

Keep **Translate Clipboard** enabled so the selection commands can display their results.

### Results and follow-ups

- Press **↵** to paste the main text into the previous app. It replaces the selection when the app preserves it.
  Use **⌘↵** to copy. **⌘K** opens all actions, including Copy Source Text and Open Extension Settings.
- Use **⌘R** to regenerate, **⌘M** to switch modes, **⌘T** to change tone or **⌘L** to change the translation target.
  The previous request stops when you switch. Explain and Slack translation have no tone selector.
- Short translations and rewrites offer alternative phrasings. Copy a numbered alternative with **⌘1–5**.
  Inputs longer than 200 characters skip alternatives.
- **⌘⇧P** reads the foreign side aloud. **⌘⌥P** slows it to 130 words per minute. Stop Reading interrupts speech.
  Speech uses macOS voices and reads up to 3,000 characters. In Vocabulary, **⌘⇧E** reads an example.
- Press **⌘J** to ask a follow-up. Choose a suggested question or type your own and press Return.
  Select a prior question to expand the answer. Copy or paste the latest answer, or copy the conversation with **⌘⇧C**.
  Use **Stop Waiting for the Answer** to cancel.
- **⌘⇧1–3** saves suggested expressions with a matching sentence when available. “Seen before” marks suggestions
  in a different saved result. “✓ In vocabulary” marks words you already saved.

### Learning and local records

Proofreading your own language focuses on spelling, grammar and awkward phrasing. In another language it also checks
naturalness and politeness, preserves common engineering terms and supplies a translation of the corrected draft.
Only labeled foreign-language corrections enter Mistakes. Another review of the same draft replaces those corrections.

Vocabulary treats case variants as the same word and keeps a lookup count. Automatic lookup covers one line of up to
three words. For Japanese, Chinese and Thai text it also requires at most 15 characters and no punctuation.
Translating a word from your own language saves the foreign equivalent. Regenerating in the same view counts once.

In History, **⌘⇧C** copies the source. In Vocabulary, it copies the example. Use **⌃X** to remove an entry or
a mistake type. **⌃⇧X** clears that collection after confirmation, including entries outside the current filter.

### Slack threads

1. Connect Slack in the AI tool selected in Extension Settings. Run **Just Select Setup** to check the reader.
   - **Codex** — Connect the Slack app in Codex. If the CLI cannot see the reader, follow
     [Slack’s Codex setup](https://docs.slack.dev/ai/slack-mcp-server/connect-to-harnesses/#codex)
     to configure a server named `slack` and run `codex mcp login slack`.
   - **Claude Code** — Connect Slack in [Claude connector settings](https://claude.ai/settings/connectors).
     Check that `claude mcp list` shows Slack as Connected.
   - **Antigravity** — Follow [Connect Slack to Antigravity](#connect-slack-to-antigravity).
     Antigravity needs its own connection even if Slack already works in Codex or Claude Code.
2. In Slack, choose **Copy link** on the parent or a reply. Leave the message unselected.
3. Run **Translate Selection** with clipboard fallback enabled, or **Translate Clipboard**.
   Paste the link by itself. Surrounding text makes it an ordinary translation.

The same tool reads and translates the thread. Automatic picks Claude Code first if installed, then Codex, then Antigravity.
A failed read never switches providers. You must have access to the linked thread.
The translation starts in your language and keeps messages in chronological order. Use **⌘L** to change languages,
**Open in Slack** to return to the thread or **⌘M** to work on the retrieved text in another mode.

#### Connect Slack to Antigravity

These steps were tested with Antigravity CLI 1.6.1 on a free Slack workspace. They use a Slack
User OAuth Token for public channels and work around an [OAuth sign-in issue](https://github.com/google-antigravity/antigravity-cli/issues/25)
where `/mcp` shows `Unauthorized` with no **Authenticate** action.

1. Open [Your Apps](https://api.slack.com/apps), choose **Create New App → From scratch**,
   name the app (for example, *Just Select*), and select the workspace you want to translate from.
2. Under **Agents**, enable **Slack Model Context Protocol (MCP) Server**.
3. Under **OAuth & Permissions → User Token Scopes**, add only `channels:history`.
   Choose **Install to Workspace** (or reinstall after changing scopes) and approve access.
   This allows the app to read public channel history. Private channels and DMs are outside this setup.
4. Open [Antigravity’s MCP configuration](https://antigravity.google/docs/mcp/?tab=cli)
   at `~/.gemini/config/mcp_config.json`. Merge the `slack` entry below into the existing
   `mcpServers` object, preserving other servers. If you previously tried OAuth, replace the
   entire `slack` entry. Keep the server name exactly `slack`.

   ```json
   {
     "mcpServers": {
       "slack": {
         "serverUrl": "https://mcp.slack.com/mcp",
         "headers": {
           "Authorization": "Bearer YOUR_SLACK_USER_OAUTH_TOKEN"
         },
         "enabledTools": ["slack_read_thread"]
       }
     }
   }
   ```

5. Save the file with the placeholder first. Run `chmod 600 ~/.gemini/config/mcp_config.json`
   to restrict access to your account. In **OAuth & Permissions**, copy the **User OAuth Token**
   (starts with `xoxp-`) and replace only `YOUR_SLACK_USER_OAUTH_TOKEN` in the file.
   Keep the space after `Bearer`. Save the file. The token is stored in plain text.
   Never commit it or share it in screenshots, chat, or bug reports.
6. Restart Antigravity CLI and check that `agy mcp list` shows `slack` as enabled.
   In **Raycast Settings → Extensions → Just Select**, set **AI Tool** to **Antigravity (Gemini)**.
   Copy a public channel thread link from that workspace and run **Translate Clipboard**.
   Confirm the result shows **Slack thread** as the source and **Antigravity** as the model.

**Just Select Setup** checks for a configured server. Only a thread translation verifies access.
If you get `Unauthorized`, check the token type, workspace, and `Bearer` prefix.
If the token is exposed, revoke it in Slack and replace it locally.

## Preferences

All preferences are in **Raycast Settings → Extensions → Just Select**.

| Setting | Default | Behavior |
| --- | --- | --- |
| AI Tool | Automatic | Prefer Claude Code, then Codex, then Antigravity. Choose one explicitly to pin the provider. |
| Your Language | Automatic | Use the first supported macOS language, falling back to English. |
| Translate Your Language Into | English | When both match, use English or Japanese if your language is English. |
| Translate Model | Fast (Recommended) | Used for translations and Add Selected Word. |
| Proofread Model | Balanced (Recommended) | Used for corrections and their explanations. |
| Rephrase Model | Balanced (Recommended) | Used for rewrites and alternatives. |
| Explain Model | Balanced (Recommended) | Used for explanations of selected text. |
| Long Text | On | Promote Claude Code Fast to Balanced above 200 characters. |
| Tone | Natural | Natural, Polite, Casual or Business. |
| Your Translate Instructions | Empty | Style and terms for translations, including Slack. |
| Your Proofread Instructions | Empty | Editing preferences. |
| Your Rephrase Instructions | Empty | Style for rewrites and alternatives. |
| Your Explain Instructions | Empty | Preferences for explanations. |
| When Nothing Is Selected | On | Use the clipboard and show a notice. Turn off to require a selection. |
| History | On | Save results, conversations and linked screenshots. |
| Vocabulary | On | Suggest up to three useful expressions. |
| Automatic Vocabulary | On | Save single-word translations and foreign-language explanations. |
| Mistakes | On | Record tagged corrections from foreign-language proofreading. |
| Path to claude | Empty | Optional absolute executable path. A leading `~` expands to your home folder. |
| Path to codex | Empty | Same behavior for Codex. |
| Path to agy | Empty | Same behavior for Antigravity CLI. |

Each instructions field takes a single line. Try “Use lowercase and a friendly engineering Slack style.”
The output format takes priority over formatting requests. Active instructions appear under **Your Instructions**.

Languages include English, Japanese, Simplified Chinese, Traditional Chinese, Korean, Spanish, French, German,
Portuguese, Italian, Russian, Vietnamese, Indonesian and Thai. Language detection runs locally on the first
3,000 characters. Text in your language goes to the second language. Other text goes to yours.
An ambiguous word or code snippet defaults to your second language.

### CLI behavior

| Tier | Claude Code | Codex | Antigravity CLI |
| --- | --- | --- | --- |
| Best | `opus` | `gpt-6.3-astra` | Gemini (high) |
| Balanced | `sonnet` | `gpt-6.2-sol` | Gemini (medium) |
| Fast | `haiku` | `gpt-6.2-sol` with low reasoning effort | Gemini (low) |

See the [Codex model list](https://developers.openai.com/codex/models/) for availability. If Codex explicitly rejects
a model, the extension retries once with the CLI default. The Codex tiers share a model for Fast and Balanced,
so automatic long-text promotion applies only to Claude Code. Follow-ups reuse the initial tier.

Claude Code uses print mode with streaming JSON and no session persistence. Regular requests disable tools, hooks
and MCP configuration. Slack retrieval separately allows the read-thread tool and denies write actions.
Antigravity picks a Gemini model from `agy models` in the Raycast environment, preferring Neon, then Helium, then Hydrogen at the requested effort. The list is cached for one hour and refreshed if the CLI rejects a model.

Antigravity CLI (tested with 1.6.1) uses [headless mode](https://antigravity.google/docs/cli/headless/)
with streaming JSON, slash commands disabled and strict tool permissions for text requests. Slack retrieval
uses a separate request with an allow rule for the Slack reader. To check account access, run
`agy login --status` and `agy models`. Choose **Antigravity (Gemini)** under **AI Tool** to use it explicitly.

All three tools start in the macOS temporary directory and receive text on stdin.

The bundled Codex CLI 0.179.0 help lists `exec` with `-` for stdin, `--json`, `--ephemeral`, `--ignore-user-config`,
`--no-subagents`, `--skip-git-repo-check` and `--sandbox read-only`.
The extension sets developer instructions separately, disables shell tools and web search, and requests no approvals.
See the [CLI reference](https://developers.openai.com/codex/cli/reference/) and
[configuration reference](https://developers.openai.com/codex/config-reference/).
The result view shows “Thinking…” until a message arrives. Some versions may deliver the whole answer at once.

## Data and permissions

- Just Select stores records on this Mac in Raycast LocalStorage. It keeps up to 200 results and 2,000 corrections.
  Matching source, mode, tone and target replace the previous result and retain its conversation.
  Disabling a collection stops future recording. Use its delete actions to erase existing entries.
- Your CLI sends the text you process and relevant instructions to its provider. Each new request includes up to
  20,000 source characters. Follow-ups also send the initial result and the latest ten question-and-answer pairs.
  Slack reads use the selected CLI’s configured connections. Codex uses an ephemeral app-server thread
  and calls only `slack_read_thread` before translating the result with tools disabled.
  Antigravity can retain its own local conversations even when Just Select History is off.
  Review these separately with `agy conversations list`. Just Select operates no server. Use only text you are allowed to share with those providers.
- **Accessibility** and **Automation → System Events** allow Raycast to read selections. Where necessary the extension
  waits for modifier keys to be released, sends ⌘C and restores the previous pasteboard. If a selection cannot be read,
  clipboard fallback can send the last copied text. Disable that setting for sensitive workflows.
- **Screen & System Audio Recording** is optional. Grant it to Raycast for screenshot translation.
  Apple Vision recognizes text on device. The extension sends recognized text to the CLI and keeps the image
  in the extension support directory only with History enabled. Unreferenced images are cleaned up on history
  reads and changes after a one-hour grace period. Setup links to this permission without guessing its state.

## Troubleshooting

After granting a macOS permission to **Raycast**, repeat the command. Open **Just Select Setup** and press **⌘R**
to check changes. Use **Copy Error Details** from an error view for the failure type, CLI version and diagnostic.
Review the diagnostic before sharing it.

| Message or symptom | What to do |
| --- | --- |
| AI tool not found | Install a CLI, sign in, then open Setup. Check the selected tool and executable path. |
| Sign in to continue | Press Return to copy the selected CLI’s sign-in command and run it in Terminal. |
| Usage limit reached | Wait for the plan to reset or choose your other installed AI tool. |
| Allow Accessibility for Raycast | Enable Raycast in Privacy & Security → Accessibility and run the command again. |
| Allow System Events for Raycast | Under Automation, enable System Events for Raycast and retry. |
| Nothing selected | Keep text selected or copy it and run Translate Clipboard. Password fields can block access. |
| Nothing selected, so the clipboard was used | Check the displayed source. Disable clipboard fallback if unwanted. |
| Could not read Slack | Check the selected tool’s Slack connection and message access as described above. |
| Request timed out | Check connectivity and press ⌘R. A notice appears after 20 seconds, timeout after 90 without text. |
| Update your AI tool | An unknown option usually means the CLI needs an update. Update it and reopen Setup. |
| Request failed | Read the original diagnostic, then use Try Again or Open Setup. |
| No text found | Allow screen recording for Raycast and capture a clear region with text. |
| Unexpected translation direction | Open Setup → Languages and set Your Language explicitly if macOS differs. |

If you use nvm, Volta or mise, run `command -v claude`, `command -v codex` or `command -v agy` in Terminal and enter the absolute path
if discovery fails. Discovery checks common install locations and then your login shell, caching the result.
If Codex is missing from the shell, Just Select also looks inside Codex.app and ChatGPT.app in
`/Applications` and `~/Applications`. A manually configured path always takes priority.
To reset selection detection after updating an app, open **Just Select Features → Actions → Forget Apps Read with ⌘C**.
