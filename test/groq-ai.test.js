const test = require('node:test');
const assert = require('node:assert/strict');
const { generateText, getConfig, DEFAULT_MODEL } = require('../lib/ai/groq');

test('uses the configured default Groq model', () => {
    assert.equal(getConfig({}).model, DEFAULT_MODEL);
    assert.equal(getConfig({ GROQ_MODEL: 'custom-model' }).model, 'custom-model');
});

test('requires a Groq API key', async () => {
    await assert.rejects(
        generateText({ prompt: 'Write a post' }, { env: {}, fetch: async () => { throw new Error('must not fetch'); } }),
        (error) => error.code === 'AI_NOT_CONFIGURED'
    );
});

test('sends a chat completion request and returns generated text', async () => {
    let request;
    const result = await generateText(
        { prompt: 'Write a short launch post', maxTokens: 200 },
        {
            env: { GROQ_API_KEY: 'test-key', GROQ_MODEL: 'openai/gpt-oss-120b' },
            fetch: async (url, options) => {
                request = { url, options, body: JSON.parse(options.body) };
                return {
                    ok: true,
                    json: async () => ({
                        choices: [{ message: { content: '  Your launch starts today.  ' } }],
                        usage: { total_tokens: 42 }
                    })
                };
            }
        }
    );
    assert.equal(request.url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(request.options.headers.authorization, 'Bearer test-key');
    assert.equal(request.body.model, 'openai/gpt-oss-120b');
    assert.equal(result.text, 'Your launch starts today.');
    assert.equal(result.usage.total_tokens, 42);
});

test('rejects an empty prompt before contacting Groq', async () => {
    await assert.rejects(
        generateText({ prompt: '   ' }, { env: { GROQ_API_KEY: 'test' } }),
        (error) => error.code === 'INVALID_PROMPT'
    );
});

test('maps Groq rate limits to a clear error', async () => {
    await assert.rejects(
        generateText({ prompt: 'Hello' }, {
            env: { GROQ_API_KEY: 'test' },
            fetch: async () => ({ ok: false, status: 429 })
        }),
        (error) => error.code === 'AI_RATE_LIMIT' && error.statusCode === 429
    );
});
