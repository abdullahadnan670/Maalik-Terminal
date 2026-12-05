import { LoggerService } from '@nestjs/common';
import { redactValue } from './redaction';

export class StructuredLogger implements LoggerService {
  private write(level: string, message: unknown, ...optionalParams: unknown[]) {
    const errorData =
      message instanceof Error
        ? { name: message.name, message: message.message, stack: message.stack }
        : null;
    const payload = {
      level,
      time: new Date().toISOString(),
      message:
        typeof message === 'string'
          ? message
          : message instanceof Error
            ? message.message
            : 'nested log',
      ...(optionalParams.length > 0 ? { context: optionalParams } : {}),
      ...(typeof message === 'object' && message !== null
        ? { data: redactValue(errorData ?? message) }
        : {}),
    };

    process.stdout.write(`${JSON.stringify(redactValue(payload))}\n`);
  }

  log(message: unknown, ...optionalParams: unknown[]) {
    this.write('info', message, ...optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]) {
    this.write('error', message, ...optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]) {
    this.write('warn', message, ...optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]) {
    this.write('debug', message, ...optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]) {
    this.write('trace', message, ...optionalParams);
  }

  fatal(message: unknown, ...optionalParams: unknown[]) {
    this.write('fatal', message, ...optionalParams);
  }
}
