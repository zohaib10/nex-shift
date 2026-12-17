import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import {
  Kafka,
  logLevel,
  type Consumer,
  type Message,
  type Producer,
} from 'kafkajs';

/**
 * The one Kafka client: a producer for the whole app, and consumers on
 * request. Off unless KAFKA_ENABLED=true (production keeps it off), in which
 * case nothing connects and publish() answers false.
 *
 * Never blocks startup or a request on Kafka: the producer connects in the
 * background and again on the next publish after a drop, so a broker that
 * was down comes back without restarting the backend. KafkaJS's own logs are
 * off (it logs every retry while a broker is down); this logs state changes.
 */
@Injectable()
export class KafkaService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(KafkaService.name);
  private readonly enabled = process.env.KAFKA_ENABLED === 'true';
  readonly topic = process.env.KAFKA_TOPIC || 'nexshift.events';

  private kafka?: Kafka;
  private producer?: Producer;
  private connected = false;
  private connecting?: Promise<boolean>;
  private readonly consumers: Consumer[] = [];
  /** While publishing keeps failing, warn once a minute, not on every retry. */
  private failingSince = 0;
  private closed = false;
  private lastFailureLog = 0;
  private failures = 0;

  onModuleInit() {
    if (!this.enabled) {
      this.logger.log('Kafka is disabled');
      return;
    }
    this.kafka = new Kafka({
      brokers: (process.env.KAFKA_BROKERS || 'localhost:9092')
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean),
      clientId: process.env.KAFKA_CLIENT_ID || 'nexshift-backend',
      connectionTimeout: 3000,
      requestTimeout: 10_000,
      retry: { initialRetryTime: 300, retries: 3 },
      logLevel: logLevel.NOTHING,
    });
    this.producer = this.kafka.producer({ allowAutoTopicCreation: false });
    this.producer.on(this.producer.events.DISCONNECT, () => {
      if (this.connected) this.logger.warn('Producer disconnected');
      this.connected = false;
    });
    // In the background: startup doesn't wait for (or fail on) Kafka.
    void this.ensureConnected();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  isConnected(): boolean {
    return this.connected;
  }

  /** One JSON message. True once the brokers acknowledged it (acks: all), false otherwise; never throws. */
  async publish(
    topic: string,
    payload: unknown,
    key?: string,
  ): Promise<boolean> {
    return this.publishBatch(topic, [
      { key: key ?? null, value: JSON.stringify(payload) },
    ]);
  }

  /** Several messages in one request. True only if all were acknowledged; never throws. */
  async publishBatch(topic: string, messages: Message[]): Promise<boolean> {
    if (
      !this.enabled ||
      !this.producer ||
      this.closed ||
      messages.length === 0
    ) {
      return messages.length === 0;
    }
    if (!(await this.ensureConnected())) return false;
    try {
      await this.producer.send({ topic, messages, acks: -1 });
      if (this.failingSince) {
        this.logger.log(
          `publishing recovered after ${this.failures} failed attempts`,
        );
        this.failingSince = this.failures = 0;
      }
      return true;
    } catch (error) {
      this.failingFor(
        `publish failed topic=${topic}: ${(error as Error).name}`,
      );
      return false;
    }
  }

  /** A consumer in `groupId`, disconnected on shutdown. Null while Kafka is disabled. */
  createConsumer(groupId: string): Consumer | null {
    if (!this.kafka) return null;
    const consumer = this.kafka.consumer({
      groupId,
      allowAutoTopicCreation: false,
    });
    this.consumers.push(consumer);
    return consumer;
  }

  private failingFor(message: string) {
    const now = Date.now();
    this.failures++;
    if (!this.failingSince) this.failingSince = now;
    if (now - this.lastFailureLog >= 60_000) {
      this.lastFailureLog = now;
      this.logger.warn(`${message} (${this.failures} failed attempts so far)`);
    }
  }

  /** Connects if needed; one attempt at a time. */
  private ensureConnected(): Promise<boolean> {
    if (this.connected) return Promise.resolve(true);
    this.connecting ??= this.producer!.connect()
      .then(() => {
        this.connected = true;
        this.logger.log('Producer connected');
        return true;
      })
      .catch((error: Error) => {
        this.failingFor(`Producer could not connect: ${error.name}`);
        return false;
      })
      .finally(() => (this.connecting = undefined));
    return this.connecting;
  }

  /**
   * After every module's onModuleDestroy (so the analytics queue has
   * flushed): consumers first, then the producer. Needs app.enableShutdownHooks().
   */
  async onApplicationShutdown(): Promise<void> {
    this.closed = true;
    await Promise.allSettled(this.consumers.map((c) => c.disconnect()));
    if (this.producer) {
      await this.producer.disconnect().catch(() => undefined);
      this.connected = false;
      this.logger.log('Kafka producer disconnected');
    }
  }
}
