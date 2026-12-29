/**
 * Ask the AI assistant one question as a real user, without the HTTP layer:
 *   npm run ai:chat -- --user <users.id> [--org <id>] [--location <id>] [--conversation <id>] [--voice] "message"
 * (--voice: as if spoken, for a spoken-style answer). Needs AI_ENABLED=true and GROQ_API_KEY. Saves the exchange like the app does,
 * and prints the stream's status events to stderr. A proposed change is
 * printed with its action id; answer "yes" in the same conversation (or call
 * POST /ai/actions/:id/confirm) to run it.
 */
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { AiService } from '../ai/ai.service';

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function main() {
  const userId = arg('user');
  const message = process.argv
    .slice(2)
    .filter(
      (a, i, all) =>
        !a.startsWith('--') &&
        (!all[i - 1]?.startsWith('--') || all[i - 1] === '--voice'),
    )
    .join(' ');
  if (!userId || !message) {
    console.error(
      'usage: npm run ai:chat -- --user <id> [--org <id>] [--location <id>] [--conversation <id>] "message"',
    );
    process.exit(2);
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const start = Date.now();
    const response = await app.get(AiService).chat(
      userId,
      {
        message,
        orgId: arg('org'),
        locationId: arg('location'),
        conversationId: arg('conversation'),
        voice: process.argv.includes('--voice') || undefined,
      },
      (e) => {
        if (e.type === 'status') console.error(`[${e.state}]`);
      },
    );
    console.log(response.message);
    if (response.action) {
      console.log(
        `\naction=${response.action.id} status=${response.action.status}`,
      );
    }
    console.log(
      `\nconversation=${response.conversationId} ms=${Date.now() - start}`,
    );
  } finally {
    await app.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
