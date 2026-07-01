import { type Context, type SessionFlavor } from 'grammy'
import { type ConversationFlavor } from '@grammyjs/conversations'

export interface SessionData {
  // intentionally minimal — app state lives in data/users.json
}

export type MyContext = Context & SessionFlavor<SessionData> & ConversationFlavor

export interface RequestRecord {
  requestId: string
  timestamp: string
  categories: string[]
  frontPhotoPath: string
  sidePhotoPath: string
  afterPhotoPath: string | null
  tokensUsed: number
  promptSent: string
  result: string
}

export interface UserRecord {
  telegramId: number
  name: string
  username: string | null
  phone: string
  firstSeenAt: string
  requestCount: number
  requests: RequestRecord[]
}

export interface UsersDB {
  [telegramId: string]: UserRecord
}
