# Imagem do Influ: instala, compila e sobe o app.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build
EXPOSE 3000
# Ao iniciar: aplica as migrações do banco, popula a demo (só se vazio) e liga o servidor
CMD ["sh", "-c", "npx drizzle-kit migrate && npx tsx src/db/seed-cli.ts --if-empty && npm start"]
