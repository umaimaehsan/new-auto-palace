import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { EmailModule } from './email.module';
import { EmailService } from './email.service';
import { isMailAddress } from './brevo.transport';

@Module({ imports: [ConfigModule.forRoot({ isGlobal: true }), EmailModule] })
class TestMailModule {}

async function main() {
  const recipient = process.argv[2]?.trim();
  if (!recipient || !isMailAddress(recipient)) {
    console.error('Usage: npm run mail:test -- your-address@example.com');
    process.exitCode = 1;
    return;
  }
  const app = await NestFactory.createApplicationContext(TestMailModule);
  try {
    const accepted = await app.get(EmailService).sendTest(recipient);
    if (!accepted) {
      console.error('Email was not confirmed. Review the transport log above.');
      process.exitCode = 1;
    } else {
      console.log('Provider accepted the email. Check your inbox, spam and Brevo transactional logs for delivery.');
    }
  } finally {
    await app.close();
  }
}
main().catch(() => { console.error('Email test could not start. Check backend configuration.'); process.exitCode = 1; });
