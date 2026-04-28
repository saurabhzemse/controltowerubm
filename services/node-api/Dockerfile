# COPILOT PROMPT:
# Dockerfile for Node.js 20 TypeScript Express app.
# Use node:20-alpine
# Install dependencies
# Build TypeScript
# Expose 8080
# Run compiled server
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE 8080
CMD ["npm", "run", "start"]