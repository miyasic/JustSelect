// Both methods run in the same process. Keep clipboard data in AppKit, including
// image, file and rich text representations that cannot round-trip as strings.
export const selectionScript = String.raw`
ObjC.import("AppKit");

function snapshot(board) {
  const items = board.pasteboardItems;
  const saved = $.NSMutableArray.alloc.init;
  if (!items || items.isNil()) return saved;
  for (let i = 0; i < items.count; i++) {
    const item = items.objectAtIndex(i);
    const clone = $.NSPasteboardItem.alloc.init;
    const types = item.types;
    for (let j = 0; j < types.count; j++) {
      const type = types.objectAtIndex(j);
      const data = item.dataForType(type);
      if (data && !data.isNil() && !clone.setDataForType(data, type)) return null;
    }
    if (Number(clone.types.count) === 0) return null;
    saved.addObject(clone);
  }
  return saved;
}

function getText(board) {
  return ObjC.unwrap(board.stringForType($.NSPasteboardTypeString)) || "";
}

function frontmost() {
  return ObjC.unwrap($.NSWorkspace.sharedWorkspace.frontmostApplication.bundleIdentifier) || "";
}

function waitForApp() {
  const deadline = Date.now() + 1000;
  while (Date.now() < deadline) {
    const app = frontmost();
    if (app && app !== "com.raycast.macos") {
      // The desktop app can become frontmost before its web view regains keyboard focus.
      delay(app === "com.openai.codex" ? 0.10 : 0.025);
      if (frontmost() === app) return app;
    } else {
      delay(0.02);
    }
  }
  return "";
}

function copy(events, result, slackPattern) {
  const app = result.app;
  const board = $.NSPasteboard.generalPasteboard;
  if (app === "com.tinyspeck.slackmacgap" && new RegExp(slackPattern, "i").test(getText(board).trim())) {
    return "";
  }

  const deadline = Date.now() + 1000;
  // Shift, Control, Option and Command, excluding Caps Lock.
  while ($.NSEvent.modifierFlags & 0x1e0000) {
    if (Date.now() >= deadline) {
      result.issue = "Release the shortcut keys before trying again.";
      return "";
    }
    delay(0.02);
  }

  const before = board.changeCount;
  const saved = snapshot(board);
  if (!saved || board.changeCount !== before) {
    result.issue = "Could not preserve the clipboard. Copy the text manually and run Translate Clipboard.";
    return "";
  }
  if (frontmost() !== app) {
    result.issue = "The active app changed before Copy could run.";
    return "";
  }
  // Send Copy only once. A delayed response must not trigger another shortcut.
  if (app === "com.openai.codex") events.keyCode(8, { using: "command down" });
  else events.keystroke("c", { using: "command down" });
  const changedBy = Date.now() + (app === "com.openai.codex" ? 1200 : 600);
  while (board.changeCount === before && Date.now() < changedBy) delay(0.015);
  if (board.changeCount === before) {
    result.issue = "The app did not update the clipboard after ⌘C.";
    return "";
  }

  // A new change count may only mean the app cleared the pasteboard. Wait for the text itself.
  const readyBy = Date.now() + 350;
  let after = board.changeCount;
  try {
    do {
      delay(0.02);
      if (frontmost() !== app) return "";
      after = board.changeCount;
      const text = getText(board);
      if (text.trim() && board.changeCount === after) return text;
    } while (Date.now() < readyBy);
    result.issue = "Copy finished without readable text.";
    return "";
  } finally {
    if (board.changeCount === after && frontmost() === app) {
      board.clearContents;
      if (Number(saved.count) > 0 && !board.writeObjects(saved)) throw Error("Could not restore the clipboard.");
    }
  }
}

function describe(error) {
  return [error.errorNumber || error.number, error.message].join(" ");
}

function readFocused(events, result, probe) {
  try {
    const process = events.applicationProcesses.whose({ frontmost: true })[0];
    const focused = process.attributes.byName("AXFocusedUIElement").value();
    if (focused) {
      const text = focused.attributes.byName("AXSelectedText").value();
      if (!probe && typeof text === "string" && text.trim() && frontmost() === result.app) result.selected = text;
    }
  } catch (error) {
    result.errors.push(describe(error));
  }
}

function run(args) {
  const probe = args[0] === "probe";
  const cache = JSON.parse(args[1]);
  const events = Application("System Events");
  const app = probe ? frontmost() : waitForApp();
  const result = { app, errors: [] };
  if (!probe && !app) {
    result.issue = "Focus did not return to the previous app. Select the text and try again.";
    return JSON.stringify(result);
  }
  const skip = !probe && cache[app] !== undefined && cache[app] < 19;
  if (!skip) readFocused(events, result, probe);
  if (!probe && !result.selected) {
    try {
      result.copied = copy(events, result, args[2]);
    } catch (error) {
      result.errors.push(describe(error));
      result.issue = "macOS could not copy the selection. Check Raycast permissions in Just Select Setup.";
    }
    // A successful copy in a previous window does not mean every control handles Copy.
    if (!result.copied && (skip || app === "com.openai.codex") && frontmost() === app) {
      readFocused(events, result, false);
    }
  }
  return JSON.stringify(result);
}
`;
