const DEFAULT_MODEL = 'openai/gpt-oss-120b';
const API_URL = 'https://api.groq.com/openai/v1/chat/completions';

function getConfig(env = process.env) {
    return {
        apiKey: env.GROQ_API_KEY || '',
        model: env.GROQ_MODEL || DEFAULT_MODEL
    };
}

async function generateText({ prompt, systemPrompt, maxTokens = 700 }, options = {}) {
    const config = getConfig(options.env || process.env);
    if (!config.apiKey) {
        const error = new Error('Groq is not configured');
        error.code = 'AI_NOT_CONFIGURED';
        throw error;
    }
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 6000) {
        const error = new Error('Prompt must contain between 1 and 6000 characters');
        error.code = 'INVALID_PROMPT';
        throw error;
    }
    const fetchImpl = options.fetch || fetch;
    const response = await fetchImpl(API_URL, {
        method: 'POST',
        headers: {
            authorization: 'Bearer ' + config.apiKey,
            'content-type': 'application/json'
        },
        body: JSON.stringify({
            model: config.model,
            messages: [
                { role: 'system', content: systemPrompt || 'You are Sullivan, a helpful social media writing assistant. Produce clear, ready-to-edit content.' },
                { role: 'user', content: prompt.trim() }
            ],
            max_completion_tokens: Math.min(Math.max(Number(maxTokens) || 700, 100), 1200)
        }),
        signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) {
        const error = new Error(response.status === 429 ? 'Groq rate limit reached' : 'Groq request failed');
        error.code = response.status === 429 ? 'AI_RATE_LIMIT' : 'AI_PROVIDER_ERROR';
        error.statusCode = response.status === 429 ? 429 : 502;
        throw error;
    }
    const data = await response.json();
    const text = data.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) {
        const error = new Error('Groq returned an empty response');
        error.code = 'AI_EMPTY_RESPONSE';
        error.statusCode = 502;
        throw error;
    }
    return {
        text: text.trim(),
        model: config.model,
        usage: data.usage || null
    };
}

module.exports = { generateText, getConfig, DEFAULT_MODEL };
