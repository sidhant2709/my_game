
## Quick Setup (No Docker)
```bash
npm run setup      # installs deps for both frontend & backend
npm run start:backend # starts backend server
npm run start:frontend # starts frontend dev server
```

## Health Check
Start backend and visit [http://localhost:5000/api/health](http://localhost:5000/api/health) to confirm backend is running.

OPENAI_API_KEY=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

# ========================
# Server Configuration
# ========================

# Port for the backend server
PORT=4000

# Database file (SQLite)
DATABASE_URL=./data/phra.sqlite

# ========================
# OpenAI Configuration
# ========================

# Your OpenAI API key (get it from https://platform.openai.com/)


# Choose the LLM model
OPENAI_MODEL=gpt-4o-mini  # or gpt-4o, gpt-3.5-turbo, etc.

# ========================
# Security / Logging
# ========================

# Set to 'development' or 'production'
NODE_ENV=development

# Enable debug logs (true/false)
DEBUG=true

