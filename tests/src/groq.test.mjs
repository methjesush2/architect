import { jest } from '@jest/globals';
import * as groq from '../../src/groq.mjs';

describe('groq.getReply', () => {
  it('returns error if config is missing messages', async () => {
    const log = { debug: jest.fn(), error: jest.fn() };
    const db = {};
    const fakeGroq = { promptConfig: {}, chat: { completions: { create: jest.fn() } } };
    const result = await groq.getReply(log, db, fakeGroq, 'app', { id: 'g' }, { id: 'c' }, new Map());
    expect(result.text).toMatch(/error/i);
  });

  it('returns error if Groq API call fails', async () => {
    const log = { debug: jest.fn(), error: jest.fn() };
    const db = {};
    const fakeGroq = { 
      promptConfig: { 
        messages: [{ role: 'system', content: 'test' }],
        model: 'llama-3.1-70b-versatile'
      }, 
      chat: { 
        completions: { 
          create: jest.fn().mockRejectedValue(new Error('API Error'))
        } 
      } 
    };
    const guild = { id: 'g', name: 'test', preferredLocale: 'en-US' };
    const channel = { id: 'c', name: 'test', topic: 'test topic' };
    const result = await groq.getReply(log, db, fakeGroq, 'app', guild, channel, new Map());
    expect(result.text).toMatch(/error/i);
  });

  it('returns successful response when API call succeeds', async () => {
    const log = { debug: jest.fn(), error: jest.fn() };
    const db = {};
    const mockResponse = {
      id: 'test-id',
      model: 'llama-3.1-70b-versatile',
      usage: { total_tokens: 100 },
      choices: [{
        message: {
          content: 'Hello, this is a test response!'
        }
      }]
    };
    const fakeGroq = { 
      promptConfig: { 
        messages: [{ role: 'system', content: 'test system message' }],
        model: 'llama-3.1-70b-versatile'
      }, 
      chat: { 
        completions: { 
          create: jest.fn().mockResolvedValue(mockResponse)
        } 
      } 
    };
    const guild = { id: 'g', name: 'test', preferredLocale: 'en-US' };
    const channel = { id: 'c', name: 'test', topic: 'test topic' };
    const result = await groq.getReply(log, db, fakeGroq, 'app', guild, channel, new Map());
    expect(result.text).toBe('Hello, this is a test response!');
    expect(result.images).toEqual([]);
  });

  // More tests can be added for other branches, e.g. with message history, with attachments, etc.
});

describe('groq.createGroq', () => {
  it('throws error if GROQ_API_KEY is not set', () => {
    const originalKey = process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY;
    expect(() => groq.createGroq()).toThrow('GROQ_API_KEY environment variable is required');
    process.env.GROQ_API_KEY = originalKey;
  });

  it('creates Groq instance when API key is set', () => {
    process.env.GROQ_API_KEY = 'test-key';
    const instance = groq.createGroq();
    expect(instance).toBeDefined();
  });
});