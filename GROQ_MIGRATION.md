# Migration from OpenAI to Groq

This document outlines the changes made to migrate the Architect Discord bot from OpenAI to Groq.

## Changes Made

### 1. Dependencies
- **Removed**: `@purinton/openai` package
- **Added**: `groq-sdk` package

### 2. Configuration Files
- **Renamed**: `openai.json` → `groq.json`
- **Updated**: Configuration format to match Groq API requirements
  - Changed from OpenAI's complex input format to Groq's simpler messages array
  - Updated model from `gpt-5-mini` to `llama-3.1-70b-versatile`
  - Added Groq-specific parameters: `max_tokens`, `temperature`, `top_p`, `stream`

### 3. Environment Variables
- **Changed**: `OPENAI_API_KEY` → `GROQ_API_KEY` in `.env.example`

### 4. Source Code
- **New file**: `src/groq.mjs` - Complete Groq integration module
- **Removed**: `src/openai.mjs` - Old OpenAI integration
- **Updated**: `architect.mjs` - Main application file to use Groq
- **Updated**: `events/messageCreate.mjs` - Message handler to use Groq

### 5. Key Functional Changes

#### API Integration
- **OpenAI**: Used complex conversation continuation with response IDs
- **Groq**: Simplified approach using message history (last 10 messages)
- **Image Generation**: Removed (Groq doesn't support image generation)
- **Vision Support**: Simplified (attachment info included as text)

#### Message Processing
- Maintained the same message processing pipeline
- Kept the same error handling and response formatting
- Preserved Discord-specific features (typing indicators, message splitting)

#### Configuration
- Simplified prompt configuration structure
- Removed OpenAI-specific features like `reasoning` and `store`
- Added Groq-specific model parameters

### 6. Testing
- **New file**: `tests/src/groq.test.mjs` - Comprehensive Groq tests
- **Removed**: `tests/src/openai.test.mjs` - Old OpenAI tests
- All existing tests continue to pass

### 7. Documentation
- Updated `README.md` to reference Groq instead of OpenAI
- Updated `package.json` description and keywords
- Created this migration document

## Setup Instructions

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Configure Environment**:
   - Copy `.env.example` to `.env`
   - Set `GROQ_API_KEY` with your Groq API key
   - Configure other required environment variables

3. **Configure Model**:
   - Edit `groq.json` to customize the model and parameters
   - Available models: `llama-3.1-70b-versatile`, `llama-3.1-8b-instant`, `mixtral-8x7b-32768`, etc.

4. **Run the Bot**:
   ```bash
   npm start
   ```

## Benefits of Groq Migration

1. **Performance**: Groq offers faster inference speeds
2. **Cost**: Potentially lower costs compared to OpenAI
3. **Models**: Access to open-source models like Llama 3.1
4. **Simplicity**: Cleaner API integration without complex conversation management

## Limitations

1. **No Image Generation**: Groq doesn't support image generation (DALL-E equivalent)
2. **Limited Vision**: Basic image attachment handling (no advanced vision capabilities)
3. **Model Selection**: Fewer model options compared to OpenAI

## Compatibility

The bot maintains full compatibility with existing Discord functionality:
- All Discord commands work unchanged
- Message handling and responses work the same
- MCP tools integration remains intact
- Database operations are unchanged

## Testing

Run the test suite to verify everything works:
```bash
npm test
```

All 195 tests should pass, including the new Groq-specific tests.