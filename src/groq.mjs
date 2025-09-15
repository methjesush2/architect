import https from 'https';
import path from 'path';
import fs from 'fs';
import Groq from 'groq-sdk';

// Helper to recursively strip null, undefined, false, empty array/object, and avoid circular references
function stripFalsy(obj, seen = new WeakSet(), depth = 0) {
    if (depth > 20) return undefined; // Prevent excessive depth
    if (obj && typeof obj === 'object') {
        if (seen.has(obj)) return undefined; // Prevent circular refs
        seen.add(obj);
    }
    if (Array.isArray(obj)) {
        const arr = obj
            .map(item => stripFalsy(item, seen, depth + 1))
            .filter(
                v =>
                    v !== null &&
                    v !== undefined &&
                    v !== false &&
                    !(Array.isArray(v) && v.length === 0) &&
                    !(typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0)
            );
        return arr.length > 0 ? arr : undefined;
    } else if (typeof obj === 'object' && obj !== null) {
        const cleaned = {};
        for (const [key, value] of Object.entries(obj)) {
            const v = stripFalsy(value, seen, depth + 1);
            if (
                v !== null &&
                v !== undefined &&
                v !== false &&
                !(Array.isArray(v) && v.length === 0) &&
                !(typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0)
            ) {
                cleaned[key] = v;
            }
        }
        return Object.keys(cleaned).length > 0 ? cleaned : undefined;
    }
    return obj;
}

async function getKey(db, appId, guildId, channelId) {
    const [rows] = await db.execute(
        'SELECT response_id FROM channels WHERE app_id = ? AND guild_id = ? AND channel_id = ? LIMIT 1',
        [appId, guildId, channelId]
    );
    if (rows && rows.length > 0) {
        return rows[0].response_id;
    }
    return null;
}

async function setKey(db, appId, guildId, channelId, responseId) {
    await db.execute(
        `REPLACE INTO channels (app_id, guild_id, channel_id, response_id) VALUES (?, ?, ?, ?)`,
        [appId, guildId, channelId, responseId]
    );
}

async function downloadImageToTmp(url, filename) {
    const cacheDir = path.join('/tmp', 'architect.cache');
    if (!fs.existsSync(cacheDir)) {
        fs.mkdirSync(cacheDir, { recursive: true });
    }
    const tmpPath = path.join(cacheDir, filename);
    if (fs.existsSync(tmpPath)) {
        return tmpPath;
    }
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(tmpPath);
        https.get(url, (response) => {
            if (response.statusCode !== 200) {
                fs.unlinkSync(tmpPath);
                return reject(new Error(`Failed to get '${url}' (${response.statusCode})`));
            }
            response.pipe(file);
            file.on('finish', () => {
                file.close(() => resolve(tmpPath));
            });
        }).on('error', (err) => {
            fs.unlinkSync(tmpPath);
            reject(err);
        });
    });
}

export function createGroq() {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        throw new Error('GROQ_API_KEY environment variable is required');
    }
    return new Groq({ apiKey });
}

export async function getReply(log, db, groq, appId, guild, channel, messages) {
    log.debug('getReply called with:', { appId, guild_id: guild.id, channel_id: channel.id, messages_count: messages.size });
    
    const config = JSON.parse(JSON.stringify(groq.promptConfig));
    if (!config.messages || !config.messages.length) {
        log.error('Groq configuration does not contain any messages.');
        return { text: "An error occurred while processing your request. Please try again later.", images: [] };
    }

    // For Groq, we'll use a simpler conversation approach without response IDs
    // since Groq doesn't have the same conversation continuation feature as OpenAI
    const conversationMessages = [...config.messages];
    
    // Replace placeholders in system message
    if (conversationMessages[0] && conversationMessages[0].role === 'system') {
        conversationMessages[0].content = conversationMessages[0].content
            .replace('{appId}', appId)
            .replace('{guildId}', guild.id)
            .replace('{guildName}', guild.name)
            .replace('{preferredLocale}', guild.preferredLocale || 'en-US')
            .replace('{channelId}', channel.id)
            .replace('{channelName}', channel.name)
            .replace('{channelTopic}', channel.topic || 'No topic set');
    }

    // Process recent messages from Discord
    const historyMessages = [];
    const messageArray = Array.from(messages.values()).reverse(); // Get messages in chronological order
    
    // Take last 10 messages to avoid token limits
    const recentMessages = messageArray.slice(-10);
    
    for (const message of recentMessages) {
        if (message.author.id === appId) {
            // Bot's previous messages
            historyMessages.push({
                role: 'assistant',
                content: message.content
            });
        } else {
            // User messages - strip falsy values and create content
            const cleanedMessage = stripFalsy(message);
            let content = JSON.stringify(cleanedMessage);
            
            // Handle image attachments (Groq supports vision models)
            let attachmentsIterable = [];
            if (message.attachments) {
                if (typeof message.attachments.values === 'function' && typeof message.attachments.toJSON === 'function') {
                    attachmentsIterable = message.attachments.toJSON();
                } else if (Array.isArray(message.attachments)) {
                    attachmentsIterable = message.attachments;
                } else if (typeof message.attachments === 'object' && message.attachments !== null) {
                    attachmentsIterable = Object.values(message.attachments);
                }
            }
            
            // For now, we'll include attachment info in text since Groq vision support varies by model
            if (attachmentsIterable && attachmentsIterable.length > 0) {
                const attachmentInfo = attachmentsIterable.map(att => {
                    return `[Attachment: ${att.name || 'unknown'}, Type: ${att.contentType || 'unknown'}]`;
                }).join(' ');
                content += ` ${attachmentInfo}`;
            }
            
            historyMessages.push({
                role: 'user',
                content: content
            });
        }
    }

    // Add history messages to conversation
    conversationMessages.push(...historyMessages);

    // Prepare the API call
    const requestConfig = {
        model: config.model,
        messages: conversationMessages,
        max_tokens: config.max_tokens || 1000,
        temperature: config.temperature || 0.7,
        top_p: config.top_p || 1,
        stream: config.stream || false
    };

    let response;
    try {
        log.debug('Groq API Call', { model: requestConfig.model, message_count: requestConfig.messages.length });
        response = await groq.chat.completions.create(requestConfig);
        log.debug('Groq API Response', { 
            id: response.id, 
            model: response.model, 
            usage: response.usage,
            choices_count: response.choices?.length 
        });
    } catch (error) {
        log.error('Error calling Groq API:', error);
        return { text: "An error occurred while processing your request. Please try again later.", images: [] };
    }

    // Extract reply from response
    let reply = null;
    if (response.choices && response.choices.length > 0) {
        const choice = response.choices[0];
        if (choice.message && choice.message.content) {
            reply = choice.message.content.trim();
        }
    }

    if (!reply) {
        log.error('Malformed or empty response from Groq API.', { response });
        reply = "An error occurred while processing your request. Please try again later.";
    }

    // Groq doesn't generate images, so we return empty images array
    return { text: reply, images: [] };
}