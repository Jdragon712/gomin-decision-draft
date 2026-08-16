import assert from "assert";
import {
  MAX_KEYS,
  defaultModelFor,
  detectProviderFromKey,
  normalizeModelName,
  sanitizeApiKey,
  splitPastedKeys,
} from "../lib/constants";
import { pickUsableModel } from "../lib/model-pick";

function testSanitizeAndDetect() {
  assert.equal(detectProviderFromKey("xai-abc123456"), "xai");
  assert.equal(detectProviderFromKey("XAI_API_KEY=xai-abc123456"), "xai");
  assert.equal(detectProviderFromKey('Bearer xai-abc123456'), "xai");
  assert.equal(detectProviderFromKey('"xai-abc123456"'), "xai");
  assert.equal(sanitizeApiKey("XAI_API_KEY=xai-hello"), "xai-hello");
  assert.equal(detectProviderFromKey("sk-or-v1-abc123456"), "openrouter");
  assert.equal(detectProviderFromKey("gsk_abc123456789"), "groq");
  assert.equal(detectProviderFromKey("sk-abc123456789"), "openai");
}

function testDefaultAndRetiredModels() {
  assert.equal(defaultModelFor("xai"), "grok-4.6");
  assert.equal(normalizeModelName("xai", "grok-2-latest"), "grok-4.6");
  assert.equal(normalizeModelName("xai", "grok-4.6"), "grok-4.6");
}

function testPickBestGrok() {
  const chosen = pickUsableModel("xai", [
    "grok-3",
    "grok-4",
    "grok-4.6",
    "grok-imagine-image-2.0",
    "grok-2-latest",
  ]);
  assert.equal(chosen, "grok-4.6");
}

function testSplitPastedKeys() {
  const keys = splitPastedKeys("xai-aaaaaaaa\nsk-or-v1-bbbbbbbb\n\nxai-aaaaaaaa");
  assert.deepEqual(keys, ["xai-aaaaaaaa", "sk-or-v1-bbbbbbbb"]);
  assert.ok(MAX_KEYS >= 8);
}

function testPickOpenRouterAndDeepseek() {
  assert.equal(
    pickUsableModel("openrouter", [
      "openai/gpt-4o-mini",
      "anthropic/claude-sonnet-4",
      "google/gemini-2.5-flash",
    ]),
    "anthropic/claude-sonnet-4"
  );
  assert.equal(
    pickUsableModel("deepseek", ["deepseek-chat", "deepseek-reasoner"]),
    "deepseek-reasoner"
  );
}

testSanitizeAndDetect();
testDefaultAndRetiredModels();
testPickBestGrok();
testSplitPastedKeys();
testPickOpenRouterAndDeepseek();
console.log("xai-key.test.ts ok");
