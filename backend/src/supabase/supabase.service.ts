import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from '@supabase/supabase-js';

type AdminClient = ReturnType<typeof createClient>;

@Injectable()
export class SupabaseService {
  private client: AdminClient;

  constructor(private configService: ConfigService) {
    const supabaseUrl = this.configService.get<string>('SUPABASE_URL');
    const supabaseKey = this.configService.get<string>('SUPABASE_SERVICE_KEY');

    if (!supabaseUrl || !supabaseKey) {
      throw new Error(
        'Missing SUPABASE_URL or SUPABASE_SERVICE_KEY in environment variables',
      );
    }

    this.client = createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  getClient(): AdminClient {
    return this.client;
  }

  async createUser(email: string, password: string) {
    const { data, error } = await this.client.auth.admin.createUser({
      email,
      password,
      email_confirm: false, // confirmed after our email code is verified
    });

    if (error) {
      throw error;
    }

    return data.user;
  }

  /** Undo createUser, e.g. when our own user row couldn't be created. */
  async deleteUser(id: string) {
    const { error } = await this.client.auth.admin.deleteUser(id);
    if (error) throw error;
  }
}
