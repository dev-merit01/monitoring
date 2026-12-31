export function contractRequest(
  db: unknown,
  user: {
    id: string;
    role: string;
    active: boolean;
    dept: string;
    holidays?: string[];
    loginActors?: string[];
    can: (right: any) => boolean;
  },
  url: URL,
  body?: unknown,
  file?: File | null,
): Promise<unknown>;
