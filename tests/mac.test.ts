import assert from "node:assert/strict";
import test from "node:test";
import { joinLines } from "../src/mac/lines";
import { parseSlackLink } from "../src/mac/slack";
import { chooseVoice } from "../src/mac/voices";

const parent = "https://team-1.slack.com/archives/C012AB/p1700000000123456";

test("a single Slack message permalink supplies its channel and parent timestamp", () => {
  assert.deepEqual(parseSlackLink(` ${parent}\n`), { channel: "C012AB", ts: "1700000000.123456", url: parent });
});

test("a Slack reply uses thread_ts even if the copied permalink includes cid", () => {
  const reply = parent + "?thread_ts=1699999999.000001";
  for (const url of [reply, reply + "&cid=C012AB"]) {
    assert.deepEqual(parseSlackLink(url), { channel: "C012AB", ts: "1699999999.000001", url });
  }
});

test("Slack detection rejects surrounding text, malformed URLs and other sites", () => {
  for (const value of [
    "please read " + parent,
    parent + "\nmore text",
    parent + "1",
    parent.slice(0, -1),
    parent + "?thread_ts=1699999999",
    parent + "?other=param",
    parent.replace("slack.com", "slack.com.example.net"),
    parent.replace("slack.com", "example.net"),
    parent.replace("https://", "http://"),
  ]) {
    assert.equal(parseSlackLink(value), undefined, value);
  }
});

test("OCR joins wrapped lines but keeps gaps and headings separate", () => {
  const lines = [
    { text: " Heading ", y: 0.8, height: 0.1 },
    { text: "First", y: 0.74, height: 0.05 },
    { text: " line ", y: 0.68, height: 0.05 },
    { text: "Next", y: 0.55, height: 0.05 },
    { text: "", y: 0.54, height: 0.05 },
    { text: "paragraph", y: 0.49, height: 0.045 },
  ];
  assert.equal(joinLines(lines), "Heading\n\nFirst line\n\nNext paragraph");
  assert.equal(joinLines([]), "");
});

test("OCR removes wrapping spaces between Japanese and Chinese characters", () => {
  const lines = ["翻訳した", "文章です。", "下一行", "CLI"].map((text, index) => ({
    text,
    y: 0.8 - 0.06 * index,
    height: 0.05,
  }));
  assert.equal(joinLines(lines), "翻訳した文章です。下一行 CLI");
});

test("speech prefers natural voices, skips novelty voices and distinguishes Chinese regions", () => {
  const voices = [
    "Bells    en_US   # ♪",
    "Daniel   en_GB   # Hello",
    "Samantha en_US   # Hi",
    "Kyoko    ja_JP   # こんにちは",
    "Tingting zh_CN   # 你好",
    "Meijia   zh_TW   # 你好",
  ].join("\n");
  assert.equal(chooseVoice(voices, "en"), "Samantha");
  assert.equal(chooseVoice(voices, "ja"), "Kyoko");
  assert.equal(chooseVoice(voices, "zh-Hant"), "Meijia");
  assert.equal(chooseVoice(voices, "zh-Hans"), "Tingting");
  assert.equal(chooseVoice("Bad News   en_US   # fake", "en"), undefined);
});
